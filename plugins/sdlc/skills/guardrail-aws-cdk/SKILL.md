---
name: guardrail-aws-cdk
description: >
  Coding guardrail for AWS infrastructure written with the AWS CDK in Python (aws-cdk-lib): stack layout,
  L1 constructs for AgentCore and Bedrock Knowledge Bases, IAM least privilege, arm64 image assets,
  context configuration, removal policies, tests that synthesise the stack in memory, and deployment
  discipline (bootstrap, diff, sandbox first). Load when creating or changing deploy/aws in a project whose
  CLAUDE.md lists guardrail-aws-cdk as active.
---

# Guardrail: AWS CDK (Python)

## Scope & versions
- `aws-cdk-lib` and `constructs` (Python) with the CDK command line (`aws-cdk` from npm; `npx aws-cdk`). AgentCore (`aws_bedrockagentcore`), Bedrock (`aws_bedrock`) and S3 Vectors (`aws_s3vectors`) are **L1 (`Cfn*`) constructs**: property names follow CloudFormation; re-read them at each upgrade (`stack.json`). One uv project in `deploy/aws/`, created by `/sdlc:component aws`. Combine with `guardrail-aws-agentcore`, `guardrail-bedrock`, `guardrail-rag`.
- The stack reads `.sdlc/components.json`; adding a component and running the tests is how infrastructure grows.

## MUST
- **Everything is code and reviewed**: no console changes to resources the stack owns; drift is a finding.
- **IAM**: one role per workload, trust policy with `aws:SourceAccount`, named actions on named resources; `Resource: "*"` only for APIs without resource-level permissions, each with a comment saying so. No `*` action and no `service:*` action (a test asserts it).
- **Data protection**: buckets block public access, enforce SSL, are encrypted and versioned, and use `RemovalPolicy.RETAIN` for data (documents, vectors, memory); test and scratch resources use `DESTROY` only in a sandbox stack.
- **Container images** are `DockerImageAsset(..., platform=Platform.LINUX_ARM64)` for AgentCore Runtime; images are scanned in CI before `cdk deploy`.
- **Configuration through CDK context** (`cdk.json`, `-c key=value`): `rag`, embedding model and dimension, JWT discovery URL and clients; no account ids or secrets in code. Environment (account, region) from `CDK_DEFAULT_*`.
- **Tag** every stack (`project`, `environment`, `owner`); name resources from the stack name so several environments can coexist.
- **Deployment discipline**: `cdk bootstrap` once per account and region; `cdk diff` reviewed before `cdk deploy`; sandbox first, production only through the release process with approval; `cdk deploy` from CI uses a role assumed through OIDC, not stored keys.
- **Outputs** expose identifiers (runtime ARN, knowledge base id), never secrets.

## NEVER
| Anti-pattern | Instead |
|---|---|
| `iam.PolicyStatement(actions=["*"], resources=["*"])` or `bedrock-agentcore:*` | the actions the workload calls |
| `RemovalPolicy.DESTROY` on a bucket with documents or a vector index | `RETAIN` |
| hard-coded account id, region, ARN or model id | context, `self.account`, `self.region`, tokens |
| a secret as a stack parameter, environment value or output | Secrets Manager reference |
| deploying from a laptop with an admin profile to production | CI role with OIDC, change review |
| editing the generated CloudFormation or `cdk.out/` | change the code, re-synthesise |

## Security rules
- Run `cdk-nag` (AwsSolutions pack, Apache-2.0) in the test suite when the project's ADR asks for it; findings are fixed or suppressed with a reason. Least privilege and encryption are the first review points of every infrastructure change (`threat-model`).

## Test rules (TDD)
- `Template.from_stack` assertions, no AWS account and no Docker needed: resource counts and key properties, protocol per runtime, authorizer only where configured, memory and knowledge base only when requested, private encrypted buckets, **no wildcard actions**, source-account conditions. A change to the stack starts with a failing assertion.
- Keep tests fast (seconds); Docker image hashing uses a temporary directory with a minimal Dockerfile.

## Automatic check
`node scripts/components.mjs check aws` (ruff, format, pytest); `uv run cdk diff` in the release workflow; `trivy config` and `checkov` on the synthesised template.

## Source
AWS CDK developer guide and API reference (aws_bedrockagentcore, aws_bedrock, aws_s3vectors, aws_iam, aws_ecr_assets); AWS Well-Architected security pillar. New (kit), 2026-11-08.
