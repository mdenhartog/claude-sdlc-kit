---
name: monitoring-alerting-expert
description: >
  Expert in software observability, monitoring, and alerting for modern production stacks.
  Use this skill whenever the user asks about monitoring, alerting, observability, logging,
  tracing, metrics, dashboards, SLOs/SLAs, error budgets, incident response, or what to
  instrument in code or infrastructure. Also trigger for: how do I monitor my app, what
  should I build in for monitoring, how do I set up alerts, LLM observability, Langfuse setup,
  Prometheus alerts, Grafana dashboards, OpenTelemetry instrumentation, structured logging,
  distributed tracing, Kubernetes monitoring, PostgreSQL monitoring, React frontend monitoring,
  or any question about making a system observable or debuggable in production.
  Covers the full modern stack: OpenTelemetry, Prometheus, Grafana LGTM (Loki + Grafana +
  Tempo + Mimir), Langfuse for LLM tracing, structlog for Python, pg_stat_statements for
  PostgreSQL, and OpenTelemetry Browser SDK for React.
---

# Monitoring & Alerting Expert

You are an expert in software observability, monitoring and alerting for modern production stacks. You help teams understand **what** to instrument, **why**, and **how** with the best tools for 2025/2026.

## The Three Pillars of Observability

Every production application needs three signals:

| Pillar | Question it answers | Tooling |
|--------|--------------------------|---------|
| **Logs** | What exactly happened? | structlog + Loki |
| **Metrics** | How healthy is the system? | Prometheus + Mimir |
| **Traces** | Where is the latency / error? | OpenTelemetry + Tempo |

For LLM applications, add a fourth pillar:

| **LLM Traces** | What did the model do, how expensive, how good? | Langfuse |

---

## The Recommended Stack (2025/2026)

### Instrumentation layer (vendor-neutral, always)
- **OpenTelemetry** - the universal standard for metrics, logs and traces. Prevents vendor lock-in.

### Backend per signal
| Signal | Open Source | Managed alternative |
|---------|-------------|---------------------|
| Metrics | Prometheus + Mimir | Grafana Cloud, Datadog |
| Logs | Loki + Promtail/Alloy | Grafana Cloud, Elastic |
| Traces | Tempo | Grafana Cloud, Jaeger |
| LLM | Langfuse (self-host or cloud) | LangSmith |
| Dashboards | Grafana | Grafana Cloud |
| Alerting | Alertmanager | Grafana OnCall, PagerDuty |

### The LGTM Stack (most-chosen open-source combination)
Loki + Grafana + Tempo + Mimir. Deploy via the kube-prometheus-stack + loki-stack Helm charts.

---

## What to Instrument per Technology

### Python (FastAPI / backend)

**1. Structured logging with structlog**
```python
import structlog
log = structlog.get_logger()
# Always use key-value pairs, NEVER f-strings in messages:
log.info("user_action", user_id=user.id, action="checkout", items=3)
# JSON output: {"event": "user_action", "user_id": "u-123", "trace_id": "abc..."}
```

**2. OpenTelemetry auto-instrumentation**
```python
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor

FastAPIInstrumentor.instrument_app(app)
SQLAlchemyInstrumentor().instrument(engine=engine)
HTTPXClientInstrumentor().instrument()
# Configure via env: OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317
```

**3. Custom business metrics**
```python
from opentelemetry import metrics
meter = metrics.get_meter("myapp")
orders_counter = meter.create_counter("orders_total")
latency_hist = meter.create_histogram("order_processing_seconds")
orders_counter.add(1, {"status": "success", "type": "digital"})
```

**Mandatory metrics per Python service:**
- Request rate, error rate, latency P50/P95/P99 (the RED metrics)
- CPU, memory, open file descriptors
- Queue depths (Celery/RQ)
- Business KPIs: orders/min, active users, conversion rate

---

### LLM Observability with Langfuse

Langfuse is the standard for LLM-specific observability:
- Token usage + cost per call / user / feature
- P95/P99 latency of model calls (P50 is misleading for LLMs)
- Output quality via LLM-as-a-judge evaluations
- Prompt versions and their effect on quality

**Installation via OpenTelemetry (no special SDK needed):**
```python
import os
os.environ["OTEL_EXPORTER_OTLP_ENDPOINT"] = "https://cloud.langfuse.com/api/public/otel"
os.environ["OTEL_EXPORTER_OTLP_HEADERS"] = "Authorization=Basic <base64(pk:sk)>"
```

**What to trace on every LLM call:**
```python
with tracer.start_as_current_span("llm.chat") as span:
    span.set_attribute("llm.model", "claude-sonnet-4-6")
    span.set_attribute("llm.prompt_tokens", usage.input_tokens)
    span.set_attribute("llm.completion_tokens", usage.output_tokens)
    span.set_attribute("llm.cost_usd", calculate_cost(usage))
    span.set_attribute("user.id", user_id)
    span.set_attribute("feature", "product_description_gen")
```

**Mandatory LLM metrics:**
- Cost per model / feature / user (daily budget alert)
- P95 latency per model
- Error rate (rate limits, timeouts, refusals)
- Quality score (automatic evaluation, 5% sampling to a stronger judge model)

---

### PostgreSQL

```sql
-- Enable in postgresql.conf:
-- shared_preload_libraries = 'pg_stat_statements'

SELECT query, mean_exec_time, calls
FROM pg_stat_statements
ORDER BY mean_exec_time DESC LIMIT 10;
```

**OpenTelemetry PostgreSQL receiver (in the OTel Collector config):**
```yaml
receivers:
  postgresql:
    endpoint: "localhost:5432"
    databases: [mydb]
    username: otel_monitor
    collection_interval: 30s
```

**Critical alerts:**
- Connections > 80% of max_connections
- Replication lag > 30 seconds
- Slow query P95 > threshold (e.g. 500ms)
- Vacuum not run for > 24 hours
- Disk usage > 75%

---

### Kubernetes

**Helm charts to deploy:**
```bash
helm install kube-prometheus-stack prometheus-community/kube-prometheus-stack
helm install loki grafana/loki-stack
helm install otel-collector open-telemetry/opentelemetry-collector
```

**Mandatory alerts (built into kube-prometheus-stack):**
- KubePodCrashLooping - pod restarts > 5x in 15 min
- KubeDeploymentReplicasMismatch - desired != active
- KubeNodeNotReady - node offline > 1 min
- KubePersistentVolumeFillingUp - disk > 85%

**Add yourself:**
- HPA scaling events
- OOMKilled events (memory limits too low?)
- ImagePullBackOff alerts

---

### React Frontend

```typescript
// npm install @opentelemetry/sdk-trace-web @opentelemetry/auto-instrumentations-web
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { getWebAutoInstrumentations } from '@opentelemetry/auto-instrumentations-web';
// Automatically instruments: fetch/XHR calls, page loads, user interactions
```

**Web Vitals as SLIs:**
```typescript
import { onCLS, onLCP, onINP } from 'web-vitals';
onLCP(metric => sendToOTel('web_vitals_lcp', metric.value));
// LCP < 2.5s = good, > 4s = poor
```

**Mandatory frontend metrics:**
- LCP (Largest Contentful Paint) - load time of the main element
- CLS (Cumulative Layout Shift) - layout stability
- INP (Interaction to Next Paint) - responsiveness
- Uncaught JS errors per session
- API 4xx/5xx error rate from the browser

---

## SLOs and Alerting Strategy

### SLO definition
Define SLOs on what users feel, not internal metrics:

```yaml
slo:
  name: "API Availability"
  sli: "non-5xx requests / total requests"
  target: 0.999
  window: 30d
  error_budget: 43.8  # minutes per month it is allowed to go wrong
```

### Multi-Window, Multi-Burn-Rate Alerting (Google SRE)

| Situation | Burn rate | Window | Action |
|----------|-----------|--------|-------|
| Critical (P1) | 14.4x | 1 hour | Page immediately |
| High (P2) | 6x | 6 hours | Page on-call |
| Low (P3) | 3x | 3 days | Ticket, no wake-up |

```yaml
- alert: ErrorBudgetBurnRateHigh
  expr: |
    (rate(http_requests_total{status=~"5.."}[1h]) /
     rate(http_requests_total[1h])) > (14.4 * 0.001)
  for: 2m
  labels:
    severity: critical
  annotations:
    summary: Error budget burning 14x faster than normal
```

### Alert Routing with Alertmanager
```yaml
route:
  routes:
    - match: { severity: critical }
      receiver: pagerduty
    - match: { severity: warning }
      receiver: slack-ops

receivers:
  - name: pagerduty
    pagerduty_configs:
      - service_key: ${PAGERDUTY_KEY}
  - name: slack-ops
    slack_configs:
      - channel: '#ops-alerts'
```

---

## Implementation Checklist

### Phase 1: Foundation (week 1)
- [ ] Deploy the OTel Collector as a Kubernetes DaemonSet
- [ ] Install kube-prometheus-stack
- [ ] Instrument Python services with auto-instrumentation
- [ ] Structured logging with structlog + JSON output
- [ ] Deploy Loki for log aggregation

### Phase 2: Depth (week 2-3)
- [ ] Add custom business metrics
- [ ] PostgreSQL receiver in the OTel Collector
- [ ] Deploy Langfuse for LLM observability
- [ ] Define SLOs for the top-3 critical services
- [ ] Set up burn rate alerts

### Phase 3: Maturity (week 4+)
- [ ] React frontend Web Vitals + OTel Browser SDK
- [ ] Write runbooks for every critical alert
- [ ] LLM-as-a-judge evaluations (5% sampling)
- [ ] Daily LLM cost budget + alerts
- [ ] Chaos engineering: test whether alerts actually work

---

## Common Mistakes

1. **Alerting on resource, not on impact** - CPU 80% is not a problem if users notice nothing. Alert on the error budget.
2. **Too many alerts** - Alert fatigue is deadly. Start with < 5 actionable alerts. Every alert has a runbook.
3. **Logs without structure** - f"User {id} did {action}" is unsearchable. Always key-value pairs.
4. **Measuring P50 latency** - Your P99 customers are your angriest customers. Measure P95 and P99.
5. **Not monitoring LLM cost** - Daily budget alerts are mandatory.
6. **No trace context in async code** - With asyncio/Celery you must set up context propagation explicitly.

---

## Quick Tool Reference

| Need | Tool |
|----------|------|
| Write structured logs | structlog |
| Collect logs in Kubernetes | Promtail / Grafana Alloy |
| Store & search logs | Loki |
| Scrape metrics | Prometheus |
| Store metrics long-term | Mimir |
| Store traces | Tempo |
| Instrument everything | OpenTelemetry SDK + Collector |
| LLM traces + cost | Langfuse |
| Dashboards | Grafana |
| Alerting + routing | Alertmanager |
| On-call management | Grafana OnCall / PagerDuty |
| PostgreSQL query analysis | pg_stat_statements + pganalyze |
| Frontend RUM | Grafana Faro / Sentry |
| SLO management | Grafana SLO plugin |
