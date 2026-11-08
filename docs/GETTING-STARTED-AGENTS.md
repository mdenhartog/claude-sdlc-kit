# Your first agent system with the kit

You will create a project with an **MCP server** (tools), an **agent** that can use them, and optionally a **Telegram gateway**, run the checks, start the pieces on your PC, and see where AWS comes in. Allow about an hour, plus the time your first model call needs credentials.

Everything here is a **component**: a small project with its own tests, Dockerfile and lockfile. The same container runs on Docker Desktop, on Kubernetes and on AWS AgentCore; you choose where it runs when you deploy.

**Before you start:** do Parts A and B of [`GETTING-STARTED.md`](GETTING-STARTED.md) (tools installed, kit folder open). For real model answers you need AWS credentials with access to an Amazon Bedrock model (Part F); everything else works without an AWS account.

---

## Part A — Create the project (5–10 minutes)

In the claude-sdlc-kit folder:

```powershell
node scripts/new-project.mjs --name "Assistant" --agents
```

Add `--channels telegram` for the chat gateway, `--platform aws` (or `hybrid`) to also get the AWS app. All options: *Create a project* in the manual.

**You should see** the steps scroll by (dependencies are installed at their latest versions) and then `Done: C:\Projects\assistant`. The project now has `mcp-servers/tools`, `agents/assistant`, `deploy/charts/component` and `.sdlc/components.json`. A last warning about `pre-commit` is harmless if you have not installed it.

## Part B — Check that everything is green (2 minutes)

```powershell
cd C:\Projects\assistant
node scripts/components.mjs list
node scripts/components.mjs check
```

**You should see** the two components listed, then for each one ruff, pyright, bandit and the tests passing, and finally `All 2 component(s) passed.` These checks run in CI too.

## Part C — Start the MCP server (3 minutes)

The MCP server needs a token; the scaffolder generated one in `.env` (`MCP_AUTH_TOKEN_TOOLS`).

```powershell
docker compose --profile components up --build tools
```

In a second terminal:

```powershell
curl.exe http://127.0.0.1:8100/ping
```

**You should see** `{"status":"Healthy"}`. Without the bearer token any other path answers `401`; that is on purpose.

## Part D — Start the agent and connect the tools (5 minutes)

The scaffolder already wired the starter components together in `.env` (the agent knows the address and token of the tools, the gateway knows the agent). In a project where you added components yourself, add these lines (the token is the value of `MCP_AUTH_TOKEN_TOOLS`), plus your AWS settings:

```
AGENT_MCP_URLS_ASSISTANT=http://tools:8000/mcp
AGENT_MCP_TOKEN_ASSISTANT=<the value of MCP_AUTH_TOKEN_TOOLS>
AWS_REGION=eu-west-1
```

Give the container credentials for Bedrock. With an SSO profile, export temporary ones into your terminal first:

```powershell
aws sso login --profile my-profile
aws configure export-credentials --profile my-profile --format powershell | Invoke-Expression
docker compose --profile components up --build assistant tools
```

(`--format env` on Linux and macOS.) Without credentials the agent starts and `/ping` works, but a question answers with a server error.

In a second terminal:

```powershell
curl.exe http://127.0.0.1:8200/ping
curl.exe -X POST http://127.0.0.1:8200/invocations -H "Authorization: Bearer <AGENT_AUTH_TOKEN_ASSISTANT from .env>" -H "Content-Type: application/json" -d "{\"prompt\": \"How many words are in: one two three four?\"}"
```

The agent only answers callers with its bearer token (`AGENT_AUTH_TOKEN_ASSISTANT`, generated into `.env` when the component was created); without it `/invocations` answers `401`. **You should see** `{"status":"Healthy"}`, then a JSON answer with `response` (and the `session_id` you can reuse to continue the conversation). The model is Bedrock's default; set `AGENT_MODEL_ID` in `.env` to choose a model or inference profile you have access to. Using another provider: change `build_model` in `agents/assistant/app/agent.py`.

## Part E — Make it do what *you* want (the real work)

The components are skeletons with passing tests. To give them a purpose, use the normal flow in Claude Code:

1. Open the project folder, run `/sdlc:setup` once (answer *Bug agent: off*, *Agents: self* for now), then `/sdlc:intent` and say what the assistant should do.
2. `/sdlc:feature <name>` takes it through spec, threat model (the MCP server, the agent and every channel are trust boundaries), design, units and test-first changes. Replace the example tools in `mcp-servers/tools/app/tools.py` and `agents/assistant/app/tools.py` that way.
3. `node scripts/components.mjs check` after every change; CI does the same on every pull request.

## Part F — Chat from your phone (optional)

Add the gateway with `/sdlc:component channel chat-gateway` (or create the project with `--channels telegram,whatsapp`). Create a Telegram bot with @BotFather, set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `TELEGRAM_ALLOWED_CHAT_IDS`, point `AGENT_URL_CHAT_GATEWAY` at `http://assistant:8080` and `AGENT_TOKEN_CHAT_GATEWAY` at the value of `AGENT_AUTH_TOKEN_ASSISTANT`, expose the gateway through a tunnel and register the webhook. The step-by-step version is the guide *Connect Telegram and WhatsApp* in the manual.

## Part G — Deploy (optional)

- **Kubernetes:** `helm upgrade --install assistant deploy/charts/component -f deploy/envs/<env>/assistant.yaml` (image, port 8080, environment, a Secret for credentials).
- **AWS AgentCore:** add the CDK app with `/sdlc:component aws`, then `/sdlc:aws deploy`: tests, `cdk diff`, your approval, deploy to a sandbox account. See *Deploy to AWS AgentCore* in the manual; production only through `/sdlc:release`.

---

## When something goes wrong

| What you see | What to do |
|---|---|
| `Missing tools` or `uv` not found | Part A of [`GETTING-STARTED.md`](GETTING-STARTED.md): `node scripts/check-tools.mjs --install`, then a new terminal. |
| `MCP_AUTH_TOKEN` or `AGENT_AUTH_TOKEN must be set to at least 32 characters` | The token line is missing or short in `.env` (the scaffolder generates both); set 32+ characters. Components refuse to start without a token, on purpose. |
| The agent answers with `NoCredentialsError` or `AccessDeniedException` | Part D: credentials in the terminal that runs Docker, `AWS_REGION` set, and the model enabled for your account in that region. |
| `AGENT_MCP_URLS must use https://…` | Plain `http://` is only accepted for localhost or a service name inside Docker (`http://tools:8000/mcp`). |
| `uv` installs into another project's environment | Unset `VIRTUAL_ENV` in your shell and run again. |
| More: | the manual, *Troubleshooting & FAQ*. |
