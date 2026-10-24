---
name: guardrail-tls-certificates
description: >
  Security guardrail for transport security and key material: TLS versions and ciphers, HSTS,
  certificate issuance and rotation (cert-manager, ACME), mTLS between services, certificate
  pinning on mobile, and storage of keys and secrets. Load when configuring ingress, service
  communication, HTTP clients, mobile networking or secrets in a project whose CLAUDE.md lists
  guardrail-tls-certificates as active.
---

# Guardrail: TLS, certificaten & sleutels

## MUST
- TLS 1.2 minimaal, TLS 1.3 waar mogelijk; moderne cipher-suites (Mozilla "intermediate" profiel).
- HSTS (`max-age` ≥ 1 jaar, `includeSubDomains`) op alle publieke hosts; HTTP → HTTPS redirect.
- Certificaten via **cert-manager** (ACME/Let's Encrypt of interne CA) met automatische rotatie; vervaldatum gemonitord met alert ≥ 14 dagen vooraf.
- Lokaal: self-signed issuer in kind/compose (mkcert), nooit certificaatvalidatie uitzetten in code.
- Interne service-to-service: mTLS (service mesh of cert-manager-certificaten) als het threat-model dat vraagt (ADR).
- Mobiel: pinning op public key (SPKI) met backup-pin en rotatieplan, alleen voor de eigen API en alleen als het threat-model dat vereist.
- Secrets en private keys in een secret store (External Secrets → cloud KMS/Vault); in Kubernetes alleen als `Secret` via die operator, nooit plain in Git.
- Uitgaande HTTP-clients valideren certificaten (default) en hebben timeouts.

## NEVER
- `verify=False`, `rejectUnauthorized: false`, `NODE_TLS_REJECT_UNAUTHORIZED=0`, `InsecureSkipVerify`.
- Private keys of `.pem`/`.p12` in repo, image of logs.
- Wildcard-certificaten delen tussen omgevingen.

## Test-regels
- CI-check van de ingress-config (testssl.sh of ZAP) op staging; test dat de app weigert te verbinden met een ongeldig certificaat.

## Automatische check
- Semgrep custom regels op de NEVER-patronen; gitleaks; checkov/kube-linter op Ingress-TLS en secrets.

## Bron
Nieuw (kit); Mozilla Server Side TLS, OWASP Transport Layer Security Cheat Sheet, OWASP MASVS-NETWORK.
