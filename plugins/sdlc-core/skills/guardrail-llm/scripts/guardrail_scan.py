#!/usr/bin/env python3
"""
Coding Guardrail — static analysis script.
Usage: python guardrail_scan.py <file_or_directory> [--json]

Scans Python, JavaScript, and TypeScript files for mechanical patterns
across all three guardrail levels. Outputs a structured report.
"""

import sys
import re
import json
from pathlib import Path
from datetime import datetime, timezone

# ── Level 1: Input patterns ──────────────────────────────────────────────────

INPUT_PATTERNS = [
    # Secrets / credentials
    (r'(?i)(password|passwd|secret|api_key|apikey|token|private_key|'
     r'access_key|client_secret|auth_token)\s*=\s*["\'][^"\']{8,}["\']',
     "HIGH", "input-security", "Possible hardcoded credential"),
    (r'(?i)sk-[a-zA-Z0-9]{20,}',
     "HIGH", "input-security", "Possible OpenAI API key"),
    (r'AKIA[0-9A-Z]{16}',
     "HIGH", "input-security", "Possible AWS access key ID"),
    (r'(?i)ghp_[a-zA-Z0-9]{36}',
     "HIGH", "input-security", "Possible GitHub personal access token"),
    # SQL injection
    (r'cursor\.execute\(\s*[fF]["\']|cursor\.execute\(\s*["\'].*["\']\s*\+',
     "HIGH", "input-security", "Possible SQL injection — string formatting in execute()"),
    (r'\.query\(\s*[fF]["\']|\.query\(\s*["\'].*["\']\s*\+',
     "HIGH", "input-security", "Possible SQL injection — string formatting in query()"),
    # Shell injection
    (r'os\.system\(.*(\+|f["\'])|subprocess\.call\(.*shell\s*=\s*True',
     "HIGH", "input-security", "Possible shell injection — user input in shell command"),
    # Unsafe deserialization
    (r'\bpickle\.loads?\(',
     "HIGH", "input-security", "Unsafe pickle deserialization — arbitrary code execution risk"),
    (r'\byaml\.load\((?!.*Loader)',
     "HIGH", "input-security", "yaml.load without SafeLoader — use yaml.safe_load"),
    (r'\beval\(',
     "HIGH", "input-security", "eval() — dangerous if input is not fully controlled"),
    (r'\bexec\(',
     "HIGH", "input-security", "exec() — dangerous if input is not fully controlled"),
    # Path traversal
    (r'open\(.*request\.|open\(.*args\.get|open\(.*params\.',
     "HIGH", "input-security", "Possible path traversal — user-controlled path in open()"),
    # No input validation on user content
    (r'request\.(args|form|json|data|get_json)\(',
     "LOW", "input-missing-validation", "User input accessed — verify injection filtering and PII redaction are applied"),
]

# ── Level 2: Prompt patterns ─────────────────────────────────────────────────

PROMPT_PATTERNS = [
    # User input injected into system prompt
    (r'role.*system.*\$\{|role.*system.*\+.*req|role.*system.*f["\'].*{',
     "HIGH", "prompt-injection-risk", "User-controlled content injected into system prompt — enables prompt injection"),
    (r'"system".*content.*\+|"system".*content.*f["\']',
     "HIGH", "prompt-injection-risk", "User-controlled content injected into system prompt"),
    # LLM output directly executed
    (r'exec\(.*(?:completion|response|output|result|llm|gpt|claude|message)',
     "HIGH", "prompt-llm-safety", "exec() on apparent LLM output — arbitrary code execution"),
    (r'eval\(.*(?:completion|response|output|result|llm|gpt|claude|message)',
     "HIGH", "prompt-llm-safety", "eval() on apparent LLM output — code injection risk"),
    (r'subprocess.*(?:completion|response|output|llm)',
     "HIGH", "prompt-llm-safety", "Shell command built from LLM output — injection risk"),
]

# ── Level 3: Output patterns ─────────────────────────────────────────────────

OUTPUT_PATTERNS = [
    # No JSON validation
    (r'JSON\.parse\([^)]*\)(?!\s*\)?\s*;?\s*\/\/.*valid)',
     "MEDIUM", "output-validation", "JSON.parse without try/catch — crashes on malformed LLM output"),
    (r'json\.loads\([^)]*\)(?!\s*except)',
     "MEDIUM", "output-validation", "json.loads without except — crashes on malformed LLM output"),
    # LLM output used directly in dangerous operations
    (r'(?:DELETE|DROP|UPDATE|INSERT).*(?:completion|response|llm_output)',
     "HIGH", "output-security", "SQL operation built from LLM output — injection risk"),
]

# ── Code quality patterns ────────────────────────────────────────────────────

QUALITY_PATTERNS = [
    (r'except\s*Exception\s*(?:as\s+\w+\s*)?:\s*\n\s*pass',
     "MEDIUM", "quality", "except Exception: pass — silently swallows errors"),
    (r'def \w+\([^)]*=\[\]',
     "MEDIUM", "quality", "Mutable default list argument"),
    (r'def \w+\([^)]*=\{\}',
     "MEDIUM", "quality", "Mutable default dict argument"),
    # Sensitive data in logs
    (r'(?:logger|logging|print)\s*\(.*(?:password|secret|token|api_key)',
     "MEDIUM", "output-security", "Possible credential in log output"),
]

ALL_PATTERNS = INPUT_PATTERNS + PROMPT_PATTERNS + OUTPUT_PATTERNS + QUALITY_PATTERNS

# Bare except is multiline — handled separately
BARE_EXCEPT_RE = re.compile(r'except\s*:\s*\n\s*pass', re.MULTILINE)

# ── Scanner ──────────────────────────────────────────────────────────────────

def scan_content(content: str, filename: str) -> list[dict]:
    findings = []
    lines = content.splitlines()

    for pattern, severity, category, msg in ALL_PATTERNS:
        for i, line in enumerate(lines, 1):
            if re.search(pattern, line):
                findings.append({
                    "severity": severity,
                    "category": category,
                    "file": filename,
                    "line": i,
                    "message": msg,
                    "code": line.strip(),
                })

    # Bare except (multiline)
    for m in BARE_EXCEPT_RE.finditer(content):
        lineno = content[:m.start()].count('\n') + 1
        findings.append({
            "severity": "MEDIUM",
            "category": "quality",
            "file": filename,
            "line": lineno,
            "message": "Bare except: pass — silently swallows ALL exceptions including KeyboardInterrupt",
            "code": "except:",
        })

    return findings


def scan_path(target: str) -> dict:
    p = Path(target)
    all_findings = []
    files_scanned = []
    extensions = {".py", ".js", ".ts", ".tsx", ".jsx"}

    if p.is_file():
        targets = [p]
    elif p.is_dir():
        targets = [f for f in p.rglob("*") if f.suffix in extensions]
    else:
        findings = scan_content(target, "<stdin>")
        return {"scanned": ["<stdin>"], "findings": findings,
                "timestamp": datetime.now(timezone.utc).isoformat()}

    for t in targets:
        try:
            content = t.read_text(errors="replace")
            all_findings.extend(scan_content(content, str(t)))
            files_scanned.append(str(t))
        except Exception as e:
            all_findings.append({
                "severity": "LOW", "category": "scan-error",
                "file": str(t), "line": 0,
                "message": f"Could not read: {e}", "code": "",
            })

    return {"scanned": files_scanned, "findings": all_findings,
            "timestamp": datetime.now(timezone.utc).isoformat()}


def format_report(result: dict) -> str:
    findings = result["findings"]
    high   = [f for f in findings if f["severity"] == "HIGH"]
    medium = [f for f in findings if f["severity"] == "MEDIUM"]
    low    = [f for f in findings if f["severity"] == "LOW"]

    lines = [
        "## Guardrail Scan — Automated Results",
        f"**Files:** {', '.join(result['scanned']) or 'none'}",
        f"**Timestamp:** {result['timestamp']}", "",
    ]

    def section(label, emoji, items):
        lines.append(f"### {emoji} {label} ({len(items)})")
        if not items:
            lines.append("(none)")
        for f in items:
            lines.append(f"- **[{f['category']}]** `{f['file']}:{f['line']}` — {f['message']}")
            if f["code"]:
                lines.append(f"  `{f['code']}`")
        lines.append("")

    section("HIGH", "🔴", high)
    section("MEDIUM", "🟡", medium)
    section("LOW", "🟢", low)

    rec = "REVIEW BEFORE MERGE" if high else "PROCEED WITH CAUTION" if medium else "PROCEED"
    lines += [
        "### Summary",
        f"{len(findings)} findings: {len(high)} high, {len(medium)} medium, {len(low)} low.",
        f"**Recommendation: {rec}**",
        "",
        "_Note: This script catches mechanical patterns. Load the skill's reference_",
        "_files for higher-level checks (groundedness, scope restriction, approval gates)._",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: guardrail_scan.py <file_or_directory> [--json]", file=sys.stderr)
        sys.exit(1)

    result = scan_path(sys.argv[1])
    if "--json" in sys.argv:
        print(json.dumps(result, indent=2))
    else:
        print(format_report(result))
