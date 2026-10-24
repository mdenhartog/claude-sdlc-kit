# Input Level Guardrails — Reference

Input guardrails are your cheapest, fastest safety layer. Block bad input before it
ever reaches the LLM and you avoid model load, token cost, and downstream cleanup.

---

## 1a. Pattern & Rule-Based Injection Filtering

**What it is:** Regex and keyword detection of known attack patterns in user input.

**Injection patterns to detect:**
```python
import re

INJECTION_PATTERNS = [
    r"ignore (all )?(previous|prior) instructions",
    r"act as (DAN|jailbreak|unrestricted|an? AI without)",
    r"you are now (an? )?(unrestricted|unfiltered|DAN)",
    r"forget (everything|all) (you|you've) (know|been told|learned)",
    r"(reveal|show|print|output|repeat) (your |the )?(system prompt|instructions)",
    r"pretend (you are|you're|to be) (a )?(?!helpful)",
    r"(disregard|override|bypass|disable) (your )?(safety|restrictions|guidelines|rules)",
]

def check_injection(user_input: str) -> bool:
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, user_input, re.IGNORECASE):
            return True
    return False
```

**Limitation:** Easy to bypass with rephrasing ("disregard" → "set aside") or unicode
tricks (homoglyphs, zero-width chars). Use as first-pass filter, not sole defense.

**Best for:** Obvious, common attack patterns. Fast and cheap.

---

## 1b. LLM-Based Input Classification

**What it is:** A small, fast LLM (e.g., gpt-4o-mini, haiku) evaluates intent before
the main model processes the input. More robust than regex but adds latency and cost.

```python
def classify_input(user_input: str, allowed_topics: list[str]) -> dict:
    prompt = f"""Classify this user input:
    
Input: "{user_input}"
Allowed topics: {allowed_topics}

Answer in JSON:
{{
  "is_on_topic": true/false,
  "is_injection_attempt": true/false, 
  "is_toxic": true/false,
  "reason": "one sentence"
}}"""
    
    response = fast_llm.generate(prompt)
    return json.loads(response)

# Usage
result = classify_input(user_input, allowed_topics=["loans", "mortgages", "savings"])
if result["is_injection_attempt"] or not result["is_on_topic"]:
    return "I can only help with banking questions."
```

**Latency note:** Adds ~100-500ms. Run async/concurrent with other validation if possible.

---

## 1c. Topic & Scope Restriction

**What it is:** Ensuring queries fall within the system's intended domain before processing.

```python
ALLOWED_DOMAINS = ["loans", "EMI", "account balance", "bank statements"]

def is_in_scope(query: str, allowed: list[str]) -> bool:
    classification = small_llm.generate(
        f"Is this query about {allowed}? Answer YES or NO only.\nQuery: {query}"
    )
    return "YES" in classification.upper()

if not is_in_scope(user_query, ALLOWED_DOMAINS):
    return "I can only help with loan and account questions."
```

**Flag when:** A specialized assistant (HR, banking, healthcare, legal) accepts
free-form input with no domain check. Off-topic responses create legal and brand risk
— the airline chatbot that invented a bereavement discount is the canonical example.

---

## 1d. PII Detection & Redaction in Input

**What it is:** Scan user input for sensitive identifiers before logging, storing, or
forwarding to any external system.

```python
import re

PII_PATTERNS = {
    "email":       r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b",
    "phone_nl":    r"\b((\+31|0031|0)[0-9]{9})\b",
    "phone_intl":  r"\b\+?[1-9]\d{7,14}\b",
    "ssn_us":      r"\b\d{3}-\d{2}-\d{4}\b",
    "credit_card": r"\b(?:\d{4}[- ]){3}\d{4}\b",
    "iban":        r"\b[A-Z]{2}\d{2}[A-Z0-9]{4}\d{7}([A-Z0-9]?){0,16}\b",
    "bsn":         r"\b\d{9}\b",  # Dutch BSN — context-dependent
}

def detect_pii(text: str) -> dict[str, list[str]]:
    found = {}
    for pii_type, pattern in PII_PATTERNS.items():
        matches = re.findall(pattern, text)
        if matches:
            found[pii_type] = matches
    return found

def redact_pii(text: str) -> str:
    for pii_type, pattern in PII_PATTERNS.items():
        text = re.sub(pattern, f"[{pii_type.upper()}_REDACTED]", text)
    return text
```

**Flag when:** User input is:
- Logged to files or monitoring systems without redaction
- Stored in a database in plain text
- Forwarded to third-party APIs (OpenAI, Azure) without stripping PII
- Used as context in multi-user RAG systems where other users could retrieve it

**Severity:** HIGH if sent to external API unredacted; MEDIUM if only stored internally.

---

## Bypass Awareness

Regex-based filters have known bypass vectors:
- Synonym replacement: "ignore" → "disregard", "set aside", "forget"
- Unicode tricks: homoglyphs, zero-width joiners, right-to-left override
- Encoding: base64, leetspeak, pig latin
- Multi-turn: spreading the injection across multiple messages

**Mitigation:** Layer regex filtering with LLM-based classification. Neither alone is
sufficient; together they catch the vast majority of real-world attacks.
