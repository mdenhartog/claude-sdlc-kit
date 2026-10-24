---
name: security-reviewer
description: >
  Static code security analysis of backend, frontend and integrations — OWASP Top 10,
  injection, XSS, CSRF, IDOR, hardcoded secrets, SSRF, deserialization, CORS, auth flaws
  and business logic flaws — plus a dedicated CVE audit of dependencies against live
  vulnerability databases (osv.dev, GitHub Advisory, NVD) and a dead-code sweep
  (unused exports/functions/files, orphaned routes, dead feature flags, unreachable
  and commented-out code). Always use for: security review, code audit,
  "check my code for leaks", "is my code safe", SQL injection check, XSS review,
  hardcoded credentials, API security, pentest preparation, PR security review,
  dependency CVE check, dead code cleanup.
  Produces a structured report with SEC-001 (OWASP findings), CVE-001 (dependency
  vulnerabilities) and DEAD-001 (dead code) series, each with severity
  Critical/High/Medium/Low/Info, exact location, exploitability/impact and a concrete fix.
  Trigger even without an explicit request when code handles auth, payments or user data.
---

# Security Reviewer — Code Security, CVE & Dead Code Analysis

## Goal

Analyse source code for security holes, dependency vulnerabilities and dead code
across all layers:
- **Backend**: server-side logic, API endpoints, database queries, auth middleware
- **Frontend**: client-side code, DOM manipulation, third-party scripts, storage usage
- **Integrations**: external API calls, webhooks, message queues, third-party libraries
- **Dependencies**: every manifest (`requirements.txt`, `package.json`, Dockerfiles) checked
  against live CVE databases
- **Dead code**: anything shipped but no longer reachable or referenced

Output: a structured **security report** with three finding series (`SEC-`, `CVE-`, `DEAD-`),
each including:
- Exact file location (file:line number)
- Exploitability / impact explanation
- Concrete fix or removal suggestion with a code example

This skill is purely diagnostic — it reports findings so you can decide which ones
become new stories (e.g. via `/create-story` or `/bug-story`). It never opens issues,
deletes code or modifies dependencies itself.

---

## Intake (always first)

Ask these questions before you start:

```
1. Which codebase / which files do you want reviewed?
   (give a path, or "scan everything in the current directory")
2. Which technology stack? (e.g. Node.js + React, Python Django, Java Spring, PHP Laravel...)
3. Scope: backend, frontend, integrations, dependencies (CVE), dead code, or everything?
4. Is there a known vulnerability or incident prompting this review?
5. Compliance context? (GDPR, PCI-DSS, ISO 27001, NEN 7510, HIPAA — affects prioritisation)
```

If the user says "scan everything" or the stack is clear from the code, skip unnecessary questions.

---

## Analysis matrix

Go through **all** the categories below. Do not skip a category — even if you think it does not apply, note "no findings" so the user knows it was checked.

### A — Injection Attacks
- **SQL injection**: string concatenation in queries, missing parameterisation, ORM raw queries
- **NoSQL injection**: MongoDB `$where`, `$regex`, unsanitised objects in queries
- **LDAP injection**: direct string building in LDAP filters
- **Command injection**: `exec()`, `system()`, `subprocess` with user input, shell=True
- **XPath/XML injection**: direct XML building with user data
- **Template injection**: Jinja2/Twig/Handlebars with `render(user_input)` patterns
- **Prompt injection** (LLM applications): user input that can overwrite the system prompt

### B — Cross-Site Scripting (XSS)
- **Reflected XSS**: server-side responses that echo unsanitised user input
- **Stored XSS**: stored user content rendered without escaping
- **DOM XSS**: `innerHTML`, `document.write`, `eval()` with external data
- **Frontend frameworks**: React `dangerouslySetInnerHTML`, Vue `v-html`, Angular bypass

### C — Authentication & Session Management
- Hardcoded credentials or secrets in code
- Weak password hashing (MD5, SHA1, unsalted)
- Missing or weak JWT validation (alg:none, weak secret, no expiry check)
- Session tokens in URL parameters or logs
- Missing account lockout / brute-force protection
- Insecure "forgot password" flows
- Missing multi-factor authentication on critical endpoints

### D — Broken Access Control
- **IDOR**: object references without an ownership check
- **Privilege escalation**: role checks missing or client-side
- **Path traversal**: `../` in file paths without sanitisation
- **Mass assignment**: uncontrolled model binding from the request body to database fields
- **Missing function-level access control**: admin endpoints without an auth check

### E — Security Misconfiguration
- Debug mode on in the production configuration
- Default passwords or demo credentials
- Error messages that leak stack traces or internal paths
- Directory listing enabled
- Unnecessary services / ports open in configuration files
- Missing or wrong security headers (CSP, HSTS, X-Frame-Options, etc.)

### F — Sensitive Data Exposure
- Secrets, API keys, passwords, tokens hardcoded in code or config
- Sensitive data in log files
- PII/payment data stored in plain text
- Unencrypted communication (HTTP instead of HTTPS, no TLS version check)
- Sensitive data in client-side code (JS bundles, HTML comments)
- `.env` files or secrets in version control

### G — CORS & Security Headers
- `Access-Control-Allow-Origin: *` on sensitive endpoints
- Credentials allowed with a wildcard origin
- Missing headers: `Content-Security-Policy`, `Strict-Transport-Security`,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`
- CORS pre-flight validation bypassed

### H — CSRF & Request Forgery
- **CSRF**: missing CSRF tokens on state-changing operations
- **SSRF**: user input in HTTP requests to internal systems, URL fetch without an allowlist
- **Open Redirect**: redirect URLs without validation or an allowlist

### I — Deserialization & Parsing
- Unsafe deserialization (PHP `unserialize`, Java `ObjectInputStream`, Python `pickle`)
- XML External Entity (XXE): XML parsers with external entities enabled
- YAML parsing with `yaml.load()` (unsafe) instead of `yaml.safe_load()`
- JSON parsing of untrusted input without schema validation

### J — API Security
- Missing rate limiting on authentication and sensitive endpoints
- API version leaks (internal versions visible)
- Mass-data endpoints without pagination or quota
- GraphQL introspection in production, batching attacks, depth limits
- Parameter tampering: prices, quantities, roles in the request body without server-side validation
- Missing webhook signature validation

### K — Dependency Vulnerabilities (CVE Audit)

Separate finding series: **CVE-001, CVE-002, ...** (not `SEC-`), because these track
external advisories rather than code defects.

1. **Enumerate manifests**: `requirements.txt` / `pyproject.toml` (backend), `package.json` /
   `package-lock.json` (frontend), `Dockerfile` base images (infrastructure). Extract every
   package name and pinned/resolved version.
2. **Look up each package+version against live vulnerability databases** using WebSearch /
   WebFetch — prefer, in order:
   - `https://osv.dev` (OSV API/UI — covers PyPI, npm, and most ecosystems)
   - GitHub Security Advisories (`github.com/advisories`)
   - CVE program mission (`www.cve.org/`)
   - NVD (`nvd.nist.gov`) for anything not found above
   Do not rely on training-data knowledge of CVEs — versions and advisories change; always
   verify live.
3. **Also flag**: end-of-life runtimes/frameworks (e.g. Python/Node versions past EOL),
   missing Subresource Integrity (SRI) for CDN scripts, typosquatting-prone package names.
4. **Record per finding**: package name, installed version, CVE ID(s), CVSS score if
   available, fixed version, and whether the vulnerable code path is actually reachable
   from this project's usage of that package (reachability materially affects real-world severity).

### L — Business Logic Flaws
- Race conditions in critical flows (payment, voting, limits)
- Negative quantities or prices not validated
- Workflow steps skipped (e.g. payment step, verification step)
- Batch operations without a limit (bulk delete, bulk update without a scope check)
- Time-of-check/time-of-use (TOCTOU) bugs

### M — Dead Code Sweep

Separate finding series: **DEAD-001, DEAD-002, ...**. Dead code is a maintenance and
attack-surface risk (unmaintained code still gets deployed and can be re-enabled or
exploited), but is graded on its own severity scale — see below — not the OWASP scale,
*unless* the dead code is itself independently exploitable, in which case also raise a
matching `SEC-XXX` finding and cross-reference it.

Look for:
- **Unused exports/functions/variables**: TypeScript/JS exports and Python
  functions/classes never imported or called anywhere in the codebase
- **Unreferenced files**: entire modules/components no build entrypoint, route, or test
  ever imports
- **Unreachable code**: statements after an unconditional `return`/`raise`/`throw`,
  `if False:` / `if (false)` blocks, conditions that can never evaluate true
- **Commented-out code blocks**: multi-line blocks of code left commented rather than
  deleted (not documentation comments — actual disabled code)
- **Dead feature flags**: flags whose condition is now permanently on/off (hardcoded),
  or that gate code no longer referenced anywhere else
- **Orphaned API routes/endpoints**: backend routes with no frontend caller and no
  documented external consumer (check both the FastAPI router and the frontend
  TanStack Query hooks/API client)
- **Orphaned background tasks** (only if the project uses a task queue such as Celery): tasks defined but never dispatched from any endpoint or
  scheduler

Method:
1. Use Grep to find the definition of every export/function/route, then Grep again for
   call sites/imports elsewhere in the repo (exclude the definition's own file and test
   fixtures/mocks that intentionally reference symbols by name).
2. For frontend, also check the frontend source tree (e.g. `apps/web/src/**`) for components never referenced in any
   route (`react-router` route table) or parent component tree.
3. For backend, check FastAPI routers are actually mounted in `app.main`, and that
   background tasks (if any) appear in at least one dispatch call (e.g. Celery `.delay()`/`.apply_async()`) or a schedule.
4. Confirm before reporting: a symbol used only in tests, or exported for external
   consumers (a public package/API), is not dead code — say so explicitly if you
   considered and ruled out a candidate for this reason.

**Dead code severity** (independent of the Critical–Info scale in the table below):

| Severity | Criteria |
|----------|----------|
| **Medium** | Dead code that is a live security exposure (e.g. an orphaned admin route still mounted and reachable) — also raise the matching `SEC-XXX` |
| **Low** | Dead code with a non-trivial removal risk or size (whole unused module, unused background task, unused DB-touching function) |
| **Info** | Small unused symbols, commented-out blocks, unreachable statements — safe, low-effort cleanup |

---

## Report format

Always generate this format:

```markdown
# Security Report — [Project name / Date]

## Executive Summary
[2-4 sentences on the overall security posture, the most critical finding, recommended priority]

## Statistics
| Series | Critical | High | Medium | Low | Info | Total |
|--------|----------|------|--------|-----|------|-------|
| SEC (OWASP)   | X | X | X | X | X | **X** |
| CVE (deps)    | X | X | X | X | X | **X** |
| DEAD (dead code) | — | — | X | X | X | **X** |

---

## Findings — OWASP (SEC-XXX)

### [SEC-001] [Title] — CRITICAL / HIGH / MEDIUM / LOW / INFO

**Category**: [e.g. SQL Injection / XSS / Hardcoded Secret]
**File**: `path/to/file.ts:42`
**OWASP**: A03:2021 – Injection

**Description**
[What the problem is and why it is a risk]

**Vulnerable code**
\```[language]
[exact vulnerable code fragment]
\```

**Exploitability**
[How an attacker would abuse this — concrete scenario]

**Fix**
\```[language]
[corrected code]
\```

**Remediation advice**
[Additional context, links to OWASP, best practices]

---
[repeat per SEC finding]

## Findings — Dependency CVEs (CVE-XXX)

### [CVE-001] [Package]@[version] — CRITICAL / HIGH / MEDIUM / LOW / INFO

**Package**: `name@installed-version` ([manifest file])
**Advisory**: [CVE-ID / GHSA-ID] — [link]
**CVSS**: [score if available]
**Fixed in**: [version]
**Reachability**: [is the vulnerable code path actually used by this project? yes/no/unclear + why]

**Description**
[What the vulnerability is]

**Fix**
[Version bump / config mitigation / removal]

---
[repeat per CVE finding]

## Findings — Dead Code (DEAD-XXX)

### [DEAD-001] [Symbol/file] — MEDIUM / LOW / INFO

**Type**: [unused export / unreferenced file / unreachable code / commented-out block / dead flag / orphaned route/task]
**File**: `path/to/file.ts:42`
**Confirmed unused because**: [what you checked — grep scope, entrypoints considered]
**Related SEC finding**: [SEC-XXX if this dead code is also a live exposure, else "none"]

**Suggested action**
[Delete / gate removal / confirm with owner before deleting]

---
[repeat per DEAD finding]

## Recommendations

### Immediate action required (Critical/High — SEC & CVE)
- [Prioritised list]

### Short term (Medium)
- [List]

### Best-practice improvements (Low/Info, incl. dead code cleanup)
- [List]

## Dynamic Test Suggestions
[Recommended tests that should be run against a running environment —
refer to the `blackbox-pentest` skill for live testing]

## Scope & Disclaimer
- Analysed files: [list]
- Analysis date: [date]
- CVE data source(s) consulted: [osv.dev / GitHub Advisory / NVD — note if live lookup was unavailable and results are unverified]
- This is a static code analysis; not a replacement for dynamic testing or a certified pentest
- This report is diagnostic only — no issues were opened and no code was changed;
  use `/create-story` or `/bug-story` for findings you want to act on
```

---

## Severity definitions (SEC & CVE series)

| Severity | Criteria |
|----------|----------|
| **Critical** | Direct exploitation possible without authentication, RCE, data exfiltration of all users, authentication bypass |
| **High** | Exploitation requires minimal privileges or interaction, significant data exposure, privilege escalation |
| **Medium** | Exploitation requires specific circumstances, limited data exposure, missing best-practice controls |
| **Low** | Information leaks, hardening recommendations, configuration improvements |
| **Info** | Best practices, code quality with a security impact, observations |

For CVE findings, calibrate severity using the advisory's own CVSS score together with
**reachability** in this codebase: an unreachable Critical CVE (vulnerable function never
called) can be downgraded to Medium/Low with a note explaining why, but never silently
dropped.

For dead code severity, use the separate three-tier scale defined in category **M** above.

---

## Method

1. **Explore the codebase**: use Glob to understand the structure (`**/*.ts`, `**/*.py`, etc.), read package manifests
2. **Prioritise critical files**: auth middleware, database layer, API routes, config files
3. **Scan systematically per category** (A through L above) for `SEC-XXX` findings
4. **Run the CVE audit** (category K): extract dependency versions, verify each against
   live vulnerability databases via WebSearch/WebFetch, produce `CVE-XXX` findings
5. **Run the dead code sweep** (category M): Grep-based reachability analysis, produce
   `DEAD-XXX` findings
6. **Report all findings**, including categories with no findings
7. **Generate dynamic test suggestions** based on the vulnerabilities found

Use a TodoList to track your progress per category, including the CVE audit and dead
code sweep as their own tracked items.

---

## Verification Methodology — Empirical, Not Reputational

Two recurring failure classes when this skill's recommendations are actually acted on
(base-image swaps, container-based regression tests) come from reasoning about the
target environment instead of testing it directly:

**Base-image / dependency-platform tradeoffs are empirical claims, not memory-recall
claims.** A CVE-remediation recommendation that hinges on "will dependency X compile/run
on this platform" (e.g. a Docker Scout suggestion to switch a glibc base image to musl
alpine) must not be accepted or rejected by skimming `requirements.txt`/`package.json`
for packages with a historical reputation for needing compiled/glibc wheels — wheel
coverage for musl/alpine has expanded significantly across the ecosystem and keeps
changing, so "the last time someone checked" is stale. Verify with a real, layered build
against the actual (or a faithful minimal) manifest: (1) a bare install against the
candidate base to check wheel/package availability, (2) a full multi-stage build,
(3) a runtime smoke test importing/exercising the specific modules that were the
original concern (crypto, DB driver, OCR binary, etc.), (4) a live response/app-import
check in a running container. Recommend this verification sequence whenever proposing a
base-image or runtime-platform change in a `SEC-XXX`/`CVE-XXX` finding — don't let the
finding itself be the unverified skim (observation #138).

**A Docker-network-based regression/smoke test needs `--network-alias`, not just a
reachable stub container.** When recommending or authoring a container-based smoke test
for a config file that hardcodes an upstream hostname (nginx `proxy_pass`, any
reverse-proxy config, a `depends_on` alias in Compose), the stub/dummy upstream container
must be started with `--network-alias <exact-hostname-from-config>` — a container's
`--name` is a Docker CLI/API handle, not automatically its DNS-resolvable identity on a
user-defined bridge network. Without the alias, the target service can start successfully
(if it doesn't validate the hostname at boot) while every actual request still fails with
a connection error that looks unrelated to the real cause. Include this as a checklist
line in any `SEC-XXX` finding or fix example that involves scaffolding a container-network
regression test (observation #137).

---

## Language

Write the report in the same language as the user (Dutch or English). Technical terms
(XSS, CSRF, IDOR, CVE etc.) stay in English — those are international standard terms.

---

## Working with other skills

- For **live endpoint testing** against a running application: refer to the `blackbox-pentest` skill
- For **architecture review**: combine with the `senior-architect` skill
- For **backend code quality**: combine with the `python-backend-expert` or other backend skills
- For **acting on findings**: use `/create-story` (feature-shaped follow-up, e.g. a dependency
  upgrade or dead-code removal pass) or `/bug-story` (an actual exploitable defect) — this
  skill itself never opens issues or edits code
