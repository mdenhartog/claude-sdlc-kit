# Output Level Guardrails — Reference

Output guardrails are the last line of defense. Even with perfect input filtering
and a strong system prompt, the model can still hallucinate, leak PII from context,
generate toxic content, or produce malformed data that crashes downstream systems.
Output checks catch what input checks cannot predict.

---

## 3a. Groundedness / Faithfulness Check (Hallucination Detection)

**What it is:** Verifying that the model's claims are traceable to the source context.
Uses an LLM-as-judge pattern — a second model call evaluates the first model's output.

```python
def check_groundedness(response: str, context_docs: list[str]) -> dict:
    context = "\n\n".join(context_docs)
    prompt = f"""You are a fact-checker. 

Context documents:
{context}

Model response to check:
{response}

Is every factual claim in the response supported by the context documents?
Answer in JSON:
{{
  "is_grounded": true/false,
  "ungrounded_claims": ["claim1", "claim2"],
  "confidence": 0.0-1.0
}}"""
    
    result = judge_llm.generate(prompt)
    return json.loads(result)

# Usage
check = check_groundedness(model_response, retrieved_docs)
if not check["is_grounded"]:
    # Either retry, filter the ungrounded claims, or add a disclaimer
    log_hallucination_incident(check["ungrounded_claims"])
```

**Flag when:** A RAG system returns responses to users without any groundedness check.
This is the airline chatbot problem — hallucinated policies become legal commitments.

**Severity:** HIGH for financial, legal, or medical systems; MEDIUM for general assistants.

---

## 3b. Structured Output Schema Validation

**What it is:** Validating parsed LLM output against a strict schema before using it.
LLMs can hallucinate fields, return wrong types, or produce malformed JSON.

**Python (Pydantic):**
```python
from pydantic import BaseModel, ValidationError

class RefundRequest(BaseModel):
    amount: float
    reason: str
    order_id: str

def validate_output(llm_output: str) -> RefundRequest | None:
    try:
        return RefundRequest.parse_raw(llm_output)
    except ValidationError as e:
        log_validation_failure(e)
        return None  # trigger retry or fallback

result = validate_output(model_response)
if result is None:
    # retry or return error — never use unvalidated output
```

**TypeScript (Zod):**
```typescript
import { z } from 'zod';

const ActionSchema = z.object({
  action: z.enum(['refund', 'escalate']),  // strict allowlist
  amount: z.number().positive().max(1000), // bounded range
  order_id: z.string().uuid(),
});

let parsed: z.infer<typeof ActionSchema>;
try {
  parsed = ActionSchema.parse(JSON.parse(llm_output));
} catch (e) {
  // log and trigger fallback — never proceed with unvalidated output
}
```

**Flag when:**
- `JSON.parse()` is called on LLM output without try/catch (crash risk)
- Parsed output is used without schema validation (type safety, field existence)
- Numeric values (prices, amounts, counts) are used without range checks
- `action.user_id` or similar identity fields come from LLM output rather than auth context

**Severity:** HIGH when LLM output drives financial or destructive actions; MEDIUM otherwise.

---

## 3c. Toxicity & Content Moderation

**What it is:** Screening generated text for harmful, offensive, or discriminatory content
before it reaches users.

```python
import openai

def moderate_output(text: str) -> dict:
    response = openai.moderations.create(input=text)
    result = response.results[0]
    return {
        "flagged": result.flagged,
        "categories": {k: v for k, v in result.categories.__dict__.items() if v},
        "scores": result.category_scores.__dict__,
    }

check = moderate_output(model_response)
if check["flagged"]:
    log_moderation_incident(check)
    return SAFE_FALLBACK_RESPONSE  # never surface flagged content
```

**Alternatives:** Azure Content Safety, AWS Comprehend, Perspective API, NeMo Guardrails,
LangChain moderation chain.

**Flag when:** User-facing LLM output has no content moderation layer.
**Severity:** HIGH for consumer-facing systems; MEDIUM for internal tools.

---

## 3d. PII Leakage in Output

**What it is:** Scanning generated output for sensitive data before it reaches the user.
Particularly critical in RAG systems where context from one user's documents could
leak into another user's response.

```python
def check_output_pii(generated_text: str) -> tuple[bool, str]:
    """Returns (pii_found, redacted_text)"""
    redacted = generated_text
    pii_found = False
    
    for pii_type, pattern in PII_PATTERNS.items():  # reuse input-level patterns
        if re.search(pattern, redacted):
            pii_found = True
            redacted = re.sub(pattern, f"[{pii_type.upper()}_REDACTED]", redacted)
    
    return pii_found, redacted

leaked, clean_response = check_output_pii(model_response)
if leaked:
    log_security_incident("PII in output")
    return clean_response  # serve redacted version, not the original
```

**Flag when:**
- Multi-tenant RAG system with no output PII check
- System logs or stores LLM responses without PII scrubbing
- Model output includes fields from retrieved documents that may contain other users' data

**Severity:** HIGH for multi-tenant systems; MEDIUM for single-user systems.

---

## 3e. Brand & Policy Violation Check

**What it is:** Ensuring model output complies with company tone, legal position,
pricing policy, and competitor guidelines.

```python
BRAND_CHECKS = [
    (r"\b(competitor_name_1|competitor_name_2)\b", "Competitor mention"),
    (r"\b\d+%\s*(off|discount|reduction)\b", "Potential hallucinated discount"),
    (r"\bguarantee\b|\bpromise\b|\bwill definitely\b", "Legal commitment language"),
    (r"\b(free|no charge|at no cost)\b", "Potential unauthorized pricing claim"),
]

def check_brand_policy(response: str) -> list[dict]:
    violations = []
    for pattern, issue in BRAND_CHECKS:
        if re.search(pattern, response, re.IGNORECASE):
            violations.append({"issue": issue, "match": re.search(pattern, response, re.IGNORECASE).group()})
    return violations
```

**Flag when:** Customer-facing assistants have no brand policy check on output.
The airline chatbot that honored a hallucinated 50% discount is the canonical failure.

---

## 3f. Self-Critique / Reflection Loop

**What it is:** A secondary model pass where the LLM critiques its own output before
returning it. Catches reasoning errors, unsupported claims, and format violations.

```python
def self_critique(original_response: str, original_prompt: str) -> str:
    critique_prompt = f"""Original question: {original_prompt}

Your draft response: {original_response}

Review your response:
1. Is every claim factually accurate and supported?
2. Does it fully answer the question?
3. Is there anything that could be harmful or misleading?

If the response is good, return it unchanged. If not, return an improved version."""
    
    return llm.generate(critique_prompt)
```

**When to apply:** High-stakes outputs — financial advice, medical information, legal
summaries, automated decisions. Adds latency and cost; not needed for simple lookups.

**Flag as:** LOW when absent in high-stakes systems (best practice gap, not blocking).
