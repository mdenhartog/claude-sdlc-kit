#!/usr/bin/env node
// Starts Claude Code against a local Ollama model for light tasks (skill model-routing).
//
// Uses Ollama's Anthropic-compatible API (Ollama >= 0.14). The environment variables are set only
// for this process, so other Claude Code sessions keep using Anthropic. All model tiers (haiku,
// sonnet, opus) map to the local model inside this session. Hooks and guardrails still apply; work
// done here still passes the normal gates before merge.
//
//   node scripts/claude-local.mjs                                    # interactive session with qwen3:8b
//   node scripts/claude-local.mjs --model qwen3-coder -- -p "Summarise the last 10 commits"
import { parseArgs } from "node:util";
import { cyan, run, yellow } from "./lib/kit.mjs";

const { values: opts, positionals: claudeArgs } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string", default: "qwen3:8b" },
    endpoint: { type: "string", default: "http://localhost:11434" },
  },
});
const { model, endpoint } = opts;

async function getJson(path, timeoutMs) {
  const response = await fetch(`${endpoint}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

let version;
try {
  ({ version } = await getJson("/api/version", 5000));
} catch {
  throw new Error(`Ollama is not reachable at ${endpoint}. Start it (ollama serve) with OLLAMA_CONTEXT_LENGTH=32768.`);
}
const [major, minor] = version.replace(/-.*$/, "").split(".").map(Number);
if (major === 0 && minor < 14) throw new Error(`Ollama ${version} is too old; the Anthropic-compatible API needs 0.14+.`);

const models = (await getJson("/api/tags", 10000)).models.map((m) => m.name);
if (!models.includes(model) && !models.includes(`${model}:latest`)) {
  throw new Error(`Model '${model}' is not pulled. Run: ollama pull ${model}   (available: ${models.join(", ")})`);
}
if (!(Number(process.env.OLLAMA_CONTEXT_LENGTH) >= 32768)) {
  console.log(yellow("Note: Claude Code needs a context window of at least 32K tokens; start Ollama with OLLAMA_CONTEXT_LENGTH=32768 if answers look truncated."));
}

console.log(cyan(`Claude Code on local model ${model} (Ollama ${version}) - light tasks only; gates still run on the normal tiers.`));
const { status } = run("claude", ["--model", model, ...claudeArgs], {
  allowFail: true,
  env: {
    ANTHROPIC_BASE_URL: endpoint,
    ANTHROPIC_AUTH_TOKEN: "ollama", // placeholder; Ollama ignores it
    ANTHROPIC_API_KEY: "",
    ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    ANTHROPIC_DEFAULT_SONNET_MODEL: model,
    ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    CLAUDE_CODE_SUBAGENT_MODEL: model,
  },
});
process.exit(status);
