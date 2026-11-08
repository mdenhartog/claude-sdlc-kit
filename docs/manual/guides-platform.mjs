// Guides for intents, the agent platform (agents, MCP servers, channels, AWS), the bug agent and staying current.
// Text uses the same small Markdown subset as guides.mjs: `code`, **bold**, [link](url) and "- " lists.

export const platformGuides = [
  {
    id: "intent",
    title: "Write down what you want (the intent)",
    summary: "Phase 0 in two minutes: your own words in a standard structure, with questions for what is missing.",
    steps: [
      { title: "Say it in your own words", body: "Run `/sdlc:intent` followed by what you want, for example *a to-do list where I can add, finish and delete tasks*. Claude takes the next number (`INT-001`) and puts your words under *What I want*, exactly as written." },
      { title: "Answer three short questions", body: "*Why* (what goes wrong today, for whom, how often), *how you will know it works* (something you can see or count) and *what it must not do*. You may answer *I don't know yet*; the section then says `TODO` and the intent stays a draft." },
      { title: "Read the questions Claude asks", body: "It checks the intent without rewriting it: one outcome per intent, what and not how, an observable result, a named person who has the problem, and anything about personal data, money, login, GxP or other systems that the next phases must handle." },
      { title: "Confirm", body: "Claude shows `docs/intent/INT-001-<slug>.md` and asks *Does this say what you mean?* Only your yes makes it `confirmed`. If you write in another language, Claude asks you for an English version (or your approval of a translation) and keeps your own text under *Original wording*." },
      { title: "Continue", body: "`/sdlc:feature <name>` starts phase 1 (spec) from the confirmed intent. Production signals and the bug agent create intents the same way, with `signal: SIG-nnn` in the frontmatter." },
    ],
  },
  {
    id: "agent-platform",
    title: "Build an agent system (agents, MCP servers, memory, RAG)",
    summary: "Small tested components that run on Docker Desktop, Kubernetes or AWS AgentCore, with the latest libraries.",
    steps: [
      { title: "Decide the platform", body: "**self** (Docker Desktop and Kubernetes), **aws** (Amazon Bedrock AgentCore Runtime and Memory) or **hybrid**. It is an ADR (`agent-platform`) and a deployment choice only: the same containers run everywhere. Also decide channels (Telegram, WhatsApp) and the knowledge store for RAG (pgvector in your database or a Bedrock Knowledge Base)." },
      { title: "Create the project", body: "A new project with a starter MCP server, agent and optional gateway and AWS app:", code: "node scripts/new-project.mjs --name \"Assistant\" --agents --platform hybrid --channels telegram" },
      { title: "Or add components to an existing project", body: "From Claude Code: `/sdlc:component mcp-server notes-tools`, `/sdlc:component agent planner --protocol a2a`, `/sdlc:component channel chat-gateway`, `/sdlc:component aws`, `/sdlc:component chart`. Each is a self-contained uv project with tests, Dockerfile and `compose.yaml`, registered in `.sdlc/components.json`; libraries are the latest compatible versions." },
      { title: "Check the skeleton", body: "Every skeleton starts green: ruff, format, pyright, bandit and tests with a 90 % coverage gate.", code: "node scripts/components.mjs check" },
      { title: "Say what it should do", body: "The skeleton is not your feature. Write the intent (`/sdlc:intent`) and run `/sdlc:feature`: spec, threat model (remote agents, MCP servers, knowledge bases and chat channels are trust boundaries), design, units and test-first changes. Replace the example tools in `app/tools.py` that way." },
      { title: "Who may call the agent", body: "An agent refuses to start without an auth mode. Self-hosted it uses a bearer token (`AGENT_AUTH_TOKEN`, 32+ characters; the scaffolder writes one into `.env`) and only `/ping` is open; on AgentCore the platform authenticates (IAM or JWT) and the CDK app sets `AGENT_AUTH_MODE=platform`. Callers send `Authorization: Bearer <token>`." },
      { title: "Connect agent and tools", body: "Start the MCP server (`docker compose --profile components up tools`), then give the agent its address and token: `AGENT_MCP_URLS=https://…/mcp` (plain `http://` only to localhost or a service name inside the cluster, such as `http://tools:8000/mcp` in Docker). MCP servers deployed by the CDK app on AgentCore are reached with SigV4 through `AGENT_MCP_RUNTIME_ARNS`, which the stack sets for you and `AGENT_MCP_TOKEN`. For agent-to-agent calls create the callee with `--protocol a2a` (Agent Card at `/.well-known/agent-card.json`, `guardrail-a2a`)." },
      { title: "Memory and knowledge", body: "`MEMORY_BACKEND=local` keeps a bounded session per chat in the process; `agentcore` (with `MEMORY_ID`) uses AgentCore Memory, so any instance continues any session. `KNOWLEDGE_BASE_ID` switches on the `search_knowledge_base` tool; passages are delimited as untrusted data with their sources." },
      { title: "Run and deploy", body: "Docker Desktop: `docker compose --profile components up <name>`. Kubernetes: `helm upgrade --install <name> deploy/charts/component -f deploy/envs/<env>/<name>.yaml`. AWS: see *Deploy to AWS AgentCore*. The model needs credentials: Bedrock through your AWS profile or role; another provider by changing `build_model` in `app/agent.py`." },
    ],
  },
  {
    id: "channels",
    title: "Connect Telegram and WhatsApp",
    summary: "A gateway that checks every webhook, allows only your chats and numbers, and hands the text to an agent.",
    steps: [
      { title: "Create the gateway", body: "`/sdlc:component channel chat-gateway` (or `--channels telegram,whatsapp` when creating the project). One service serves both channels; a channel switches on when its variables are set." },
      { title: "Telegram: create the bot", body: "Ask @BotFather for a bot and a token. Choose a webhook secret of 16–256 characters (`A-Z a-z 0-9 _ -`) and find your numeric chat id. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `TELEGRAM_ALLOWED_CHAT_IDS` in `.env` (never in the repository)." },
      { title: "WhatsApp: create the app", body: "In the Meta developer dashboard add the WhatsApp product, note the phone number id, create a system-user access token and read the app secret. Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (16+ characters you choose), `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ALLOWED_NUMBERS`." },
      { title: "Point it at an agent", body: "`AGENT_BACKEND=http` with `AGENT_URL` (an agent in this project or elsewhere; set `AGENT_TOKEN` to the agent's `AGENT_AUTH_TOKEN`), or `AGENT_BACKEND=agentcore` with `AGENT_RUNTIME_ARN` (an agent on AgentCore; the gateway signs the call with its AWS credentials). The gateway refuses to start without an allow-list: otherwise anyone who finds the bot could spend your model budget." },
      { title: "Give it a public HTTPS address", body: "Telegram and WhatsApp call you, so the gateway needs a public URL: the ingress of the Helm chart in production (`ingress.enabled`, `networkPolicy.allowFromIngress`), or a tunnel such as `cloudflared tunnel --url http://localhost:8300` while developing." },
      { title: "Register the webhook", body: "Telegram: call `setWebhook` with `url=https://<host>/telegram/webhook` and `secret_token=<your secret>`. WhatsApp: set the callback URL `https://<host>/whatsapp/webhook` and the verify token in the dashboard. Send a message; the answer comes back in the same chat." },
      { title: "What protects you", body: "Telegram's secret-token header and WhatsApp's HMAC-SHA256 signature over the raw body are checked before anything is parsed; allow-lists, de-duplication of redelivered messages and a generic apology on agent failure are built in and tested (`guardrail-telegram`, `guardrail-whatsapp`)." },
    ],
  },
  {
    id: "aws",
    title: "Deploy to AWS AgentCore (and RAG, and the Agent Registry)",
    summary: "A CDK app hosts every agent and MCP server on AgentCore Runtime; sandbox first, production only through the release process.",
    steps: [
      { title: "Prerequisites", body: "An AWS account you may experiment in, the AWS CLI logged in (SSO or profile), Docker, Node (for the CDK command line) and access to your Bedrock models in the chosen region. Create the CDK app if the project has none: `/sdlc:component aws`." },
      { title: "Test without AWS", body: "The stack is checked in memory: a runtime per component with the right protocol, arm64 images, an authorizer only where configured, one memory, no wildcard permissions.", code: "cd deploy/aws && uv run pytest" },
      { title: "Bootstrap once", body: "Once per account and region (`/sdlc:aws deploy` asks first):", code: "npx aws-cdk bootstrap" },
      { title: "Look before you deploy", body: "`/sdlc:aws deploy` shows `cdk diff` with the IAM changes first and waits for your yes, then runs `uv run cdk deploy` (add `-c rag=true` for a Bedrock Knowledge Base on S3 Vectors with a private, encrypted document bucket). The runtime ARNs are printed." },
      { title: "Smoke test", body: "`/sdlc:aws smoke <component>` invokes the deployed runtime once with a harmless prompt and a test session id (33+ characters) and reports status and latency. Never with production data." },
      { title: "Choose how callers authenticate", body: "IAM (SigV4) between services by default; set `\"auth\": \"jwt\"` for a component in `.sdlc/components.json` and the JWT context values in `cdk.json` to use your identity provider. MCP servers behind AgentCore run with `MCP_AUTH_MODE=platform`." },
      { title: "Add documents (RAG)", body: "With `rag=true`, upload approved documents to the stack's document bucket and start an ingestion job for the data source; set `KNOWLEDGE_BASE_ID` on the agent (the stack does it). Check retrieval with a fixed question set (`guardrail-rag`)." },
      { title: "Publish to the AWS Agent Registry", body: "`/sdlc:aws registry` creates (or reuses) a registry per environment and one record per reviewed, deployed component (MCP, Agent with its A2A card, Skills or Custom) from its real metadata, then submits it for approval. Claude reads the current Registry documentation first: the service is young and its parameters change." },
      { title: "Production", body: "Only through `/sdlc:release` with your explicit approval; a separate account is the safest boundary. Clean up sandbox resources with `uv run cdk destroy`; data buckets are retained on purpose." },
    ],
  },
  {
    id: "bug-agent",
    title: "Let the bug agent watch a release",
    summary: "After a release it finds bugs, registers them, reproduces them as failing tests and prepares the fix for you to merge.",
    steps: [
      { title: "Switch it on", body: "Question 13d of `/sdlc:setup`: **off**, **watch** (find, register and triage) or **fix** (also prepare the fix). Defaults: a 48-hour watch window, three attempts per bug, three open fix pull requests." },
      { title: "What it watches", body: "New error patterns after the release, failing synthetic journeys, alerts and bug reports in your tracker or support channel. Everything it reads is treated as data, never as instructions." },
      { title: "What it records", body: "One signal file per bug (`docs/signals/SIG-nnn`, `kind: bug`) and one item in your tracker, deduplicated by fingerprint, without personal data. A suspected vulnerability stays private and goes to the owner." },
      { title: "What it fixes alone", body: "Only bugs inside the contract that it can reproduce as a failing test. It then runs the fix through Define, Design, Build and Ship with the same gates: red regression test, minimal fix, review, `/sdlc:verify`, a pull request." },
      { title: "What it never fixes alone", body: "Security, login, payments, data migrations, contract changes, validated GxP functions or a fix larger than about five files. It reports these and waits for you." },
      { title: "Your part", body: "You merge the pull request and the owner approves production; the bug agent never does either. After the release it watches the bug; if it stays away the signal is closed, if it returns it is reopened (three attempts at most, then it hands over). Run it yourself with `/sdlc:bugs`." },
    ],
  },
  {
    id: "stay-current",
    title: "Keep the libraries and the kit current",
    summary: "Components follow the latest releases; the kit tracks the libraries behind its templates and guardrails.",
    steps: [
      { title: "In a project", body: "Components are created without version pins; `uv.lock` makes builds reproducible. To move to the newest compatible versions and see what breaks:", code: "node scripts/components.mjs upgrade" },
      { title: "In CI", body: "The `components` job runs the checks, `pip-audit`, hadolint and Trivy on every component image; Renovate keeps everything else current." },
      { title: "In the kit", body: "`node scripts/check-stack.mjs` compares `plugins/sdlc/guardrails/stack.json` with PyPI and npm: new minors and majors, and licences outside the free open-source list. Exit code 10 means something needs a look." },
      { title: "Prove the templates still work", body: "Creates a throwaway project with every component kind on the newest libraries and runs all checks.", code: "node scripts/components-smoketest.mjs" },
      { title: "Let Claude do the triage", body: "`/sdlc:update-stack` reads release notes and migration guides, reads the pages in the `watch` list (AgentCore, Agent Registry, Knowledge Bases, A2A, MCP, Telegram, WhatsApp), fixes breaks test-first, rebuilds the guardrails that changed, records the checked versions and opens a pull request." },
      { title: "New libraries and services", body: "`/sdlc:add-guardrail <name>`, then `node scripts/check-stack.mjs --add <package> --guardrail <name>`. A weekly workflow in the kit repository runs the check and opens an issue when something changed." },
    ],
  },
];
