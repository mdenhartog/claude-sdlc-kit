# AWS (AgentCore, Bedrock, RAG)

A CDK app (Python) that hosts every agent and MCP server of `.sdlc/components.json` on **Amazon Bedrock AgentCore Runtime**, adds **AgentCore Memory** for agents that use it, and optionally a **Bedrock Knowledge Base** (RAG on Amazon S3 Vectors). Channel gateways (Telegram, WhatsApp) need a public HTTPS endpoint and run with the Helm chart or any container service; they call the agent through `AGENT_BACKEND=agentcore`.

| Command (from `deploy/aws`) | What it does |
|---|---|
| `uv run pytest` | synthesises the stack in memory and checks it: no AWS account or Docker build needed |
| `uv run cdk synth` | the CloudFormation template (CDK CLI: `npm i -g aws-cdk`, or `npx aws-cdk`) |
| `uv run cdk deploy -c rag=true` | builds the arm64 images, pushes them and creates the runtimes (`-c rag=true` adds the Knowledge Base) |
| `uv run cdk diff` | what a deploy would change |

First time per account and region: `npx aws-cdk bootstrap`. Authentication of a hosted component is IAM (SigV4) by default; set `"auth": "jwt"` for a component in `.sdlc/components.json` and the context values `jwt_discovery_url` and `jwt_allowed_clients` in `cdk.json` to use your identity provider. Deploy to a sandbox account first; production only through the project's release process.

Register what you deploy in the **AWS Agent Registry** so other teams can discover it: `/sdlc:aws registry` (skill `agent-platform`).
