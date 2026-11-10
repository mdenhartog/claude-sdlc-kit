// Pure helpers behind scripts/add-component.mjs: component kinds, name rules, template rendering, and
// the registry (.sdlc/components.json) that the CDK app, the CI job and `scripts/components.mjs` read.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isTemplateText, run } from "./kit.mjs";

/** Packages are added WITHOUT a version so uv resolves the latest compatible release at generation time. */
const DEV = ["pytest", "pytest-asyncio", "pytest-cov", "httpx2", "ruff", "pyright", "bandit", "pip-audit"];

export const KINDS = {
  "mcp-server": {
    root: "mcp-servers", template: "mcp-server", protocol: "MCP", basePort: 8100, containerPort: 8000,
    packages: ["mcp", "uvicorn", "pydantic"], dev: DEV,
  },
  agent: {
    root: "agents", template: "agent", protocol: "HTTP", basePort: 8200, containerPort: 8080,
    packages: ["bedrock-agentcore[strands-agents,a2a]", "strands-agents", "httpx", "uvicorn", "pydantic"], dev: DEV,
  },
  channel: {
    root: "channels", template: "channel", protocol: "HTTP", basePort: 8300, containerPort: 8000,
    packages: ["fastapi", "uvicorn", "pydantic", "httpx2", "boto3"], dev: DEV,
  },
};

/** Infrastructure add-ons copied once per project. */
export const INFRA = {
  aws: { template: "aws", target: join("deploy", "aws"), packages: ["aws-cdk-lib", "constructs"], dev: ["pytest", "ruff", "pip-audit"] },
  chart: { template: "chart", target: join("deploy", "charts", "component"), packages: [], dev: [] },
};

/** What each component kind is for, as the starting responsibility in the architecture model. */
const ARCHITECTURE_ROLE = {
  "mcp-server": "Exposes tools and resources to agents over MCP; refine what it owns in phase 3.",
  agent: "Agent that answers requests with a model and the tools it is given; refine what it owns in phase 3.",
  channel: "Gateway between a chat channel (Telegram, WhatsApp) and an agent; refine what it owns in phase 3.",
};

/** Adds the component to docs/architecture/model.json through the project's own scripts/architecture.mjs (skipped for older projects). */
export function registerInArchitecture(project, { id, kind, path }) {
  const script = join(project, "scripts", "architecture.mjs");
  if (!existsSync(script) || !existsSync(join(project, "docs", "architecture", "model.json"))) return false;
  run("node", [script, "add", "--root", project, "--id", id, "--kind", kind, "--path", path, "--responsibility", ARCHITECTURE_ROLE[kind]], { cwd: project });
  return true;
}

export function validateName(name) {
  if (!/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(name ?? "")) {
    throw new Error(`Name '${name}' must be lowercase kebab-case, 3-32 characters (letters, digits, hyphens), e.g. 'notes-assistant'.`);
  }
  return name;
}

export const readRegistry = (project) => {
  const file = join(project, ".sdlc", "components.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { components: [] };
};

export function writeRegistry(project, registry) {
  const file = join(project, ".sdlc", "components.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
}

/** Next free host port for a kind (localhost only; the registry is the source of truth). */
export function nextPort(registry, kind) {
  const used = new Set(registry.components.map((c) => c.port));
  let port = KINDS[kind].basePort;
  while (used.has(port)) port += 1;
  return port;
}

export function placeholdersFor({ name, projectSlug, port, containerPort = 8000, protocol = "http", owner = "OWNER" }) {
  return {
    "{{NAME}}": name,
    "{{NAME_SNAKE}}": name.replaceAll("-", "_"),
    "{{NAME_UPPER}}": name.replaceAll("-", "_").toUpperCase(),
    "{{PROJECT_SLUG}}": projectSlug,
    "{{PROJECT_NAME}}": projectSlug,
    "{{GITHUB_OWNER}}": owner,
    "{{PORT}}": String(port),
    "{{CONTAINER_PORT}}": String(containerPort),
    "{{PROTOCOL}}": protocol,
  };
}

function fill(dir, placeholders) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { fill(full, placeholders); continue; }
    const buffer = readFileSync(full);
    if (!isTemplateText(entry.name, buffer)) continue;
    const text = buffer.toString("utf8");
    let filled = text;
    for (const [key, value] of Object.entries(placeholders)) filled = filled.split(key).join(value);
    if (filled !== text) writeFileSync(full, filled, "utf8");
  }
}

/** Copies a template directory to `target` and fills the placeholders. Refuses to overwrite. */
export function renderTemplate({ kitRoot, template, target, placeholders }) {
  const source = join(kitRoot, "templates", "components", template);
  if (!existsSync(source)) throw new Error(`Unknown template '${template}'`);
  if (existsSync(target) && readdirSync(target).length > 0) throw new Error(`'${target}' already exists and is not empty`);
  cpSync(source, target, { recursive: true });
  fill(target, placeholders);
}

/** Adds `include: - <relPath>` to the root compose.yaml (Compose 2.20+), once. */
export function includeInCompose(project, relPath) {
  const file = join(project, "compose.yaml");
  if (!existsSync(file)) return false;
  const entry = relPath.replaceAll("\\", "/");
  let text = readFileSync(file, "utf8");
  if (text.includes(`- ${entry}`)) return false;
  if (/^include:\s*$/m.test(text)) {
    text = text.replace(/^include:\s*$/m, `include:\n  - ${entry}`);
  } else {
    text = text.replace(/^(name:.*\n)/m, `$1include:\n  - ${entry}\n`);
  }
  writeFileSync(file, text, "utf8");
  return true;
}

/** Component directories that contain a pyproject.toml, as listed in the registry. */
export function componentDirs(project) {
  return readRegistry(project).components
    .map((c) => ({ ...c, dir: join(project, c.path) }))
    .filter((c) => existsSync(join(c.dir, "pyproject.toml")) && statSync(c.dir).isDirectory());
}

/** Without uv the packages are still written into pyproject.toml (unpinned), so the next `uv lock` resolves the latest versions. */
export function declareDependencies(dir, { packages, dev }) {
  const file = join(dir, "pyproject.toml");
  const list = (items) => `[${items.map((item) => JSON.stringify(item)).join(", ")}]`;
  const text = readFileSync(file, "utf8")
    .replace(/^dependencies = \[\]$/m, `dependencies = ${list(packages)}`)
    .replace(/^dev = \[\]$/m, `dev = ${list(dev)}`);
  writeFileSync(file, text, "utf8");
}
