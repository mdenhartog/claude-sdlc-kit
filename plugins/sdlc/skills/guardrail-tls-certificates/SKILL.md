---
name: guardrail-tls-certificates
description: >
  Security guardrail for transport security and key material: TLS versions and ciphers, HSTS,
  certificate issuance and rotation (cert-manager, ACME), mTLS between services, certificate
  pinning on mobile, and storage of keys and secrets. Load when configuring ingress, service
  communication, HTTP clients, mobile networking or secrets in a project whose CLAUDE.md lists
  guardrail-tls-certificates as active.
---

# Guardrail: TLS, certificates & keys

## MUST
- TLS 1.2 minimum, TLS 1.3 where possible; modern cipher suites (Mozilla "intermediate" profile).
- HSTS (`max-age` ≥ 1 year, `includeSubDomains`) on all public hosts; HTTP → HTTPS redirect.
- Certificates via **cert-manager** (ACME/Let's Encrypt or an internal CA) with automatic rotation; expiry monitored with an alert ≥ 14 days ahead.
- Locally: a self-signed issuer in kind/compose (mkcert); never disable certificate validation in code.
- Internal service-to-service: mTLS (service mesh or cert-manager certificates) when the threat model asks for it (ADR).
- Mobile: pin the public key (SPKI) with a backup pin and a rotation plan, only for our own API and only when the threat model requires it.
- Secrets and private keys in a secret store (External Secrets → cloud KMS/Vault); in Kubernetes only as a `Secret` via that operator, never plain in Git.
- Outbound HTTP clients validate certificates (the default) and have timeouts.

## NEVER
- `verify=False`, `rejectUnauthorized: false`, `NODE_TLS_REJECT_UNAUTHORIZED=0`, `InsecureSkipVerify`.
- Private keys or `.pem`/`.p12` files in the repo, an image or logs.
- Sharing wildcard certificates between environments.

## Test rules
- A CI check of the ingress config (testssl.sh or ZAP) on staging; a test that the app refuses to connect with an invalid certificate.

## Automatic check
- Semgrep kit rule `kit-tls-verification-disabled` and rules for the other NEVER patterns; gitleaks; checkov/kube-linter on Ingress TLS and secrets.

## Source
New (kit); Mozilla Server Side TLS, OWASP Transport Layer Security Cheat Sheet, OWASP MASVS-NETWORK.
