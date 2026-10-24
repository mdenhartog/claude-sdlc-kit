// GAMP 5 evidence reporter: writes run.json (execution environment, IQ data) and, per scenario
// and project, record.json plus every screenshot, video and trace into validation/evidence/runs.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";

import { REPO_ROOT, RUNS_DIR } from "./paths";

type Mapping = Record<string, unknown>;
type Attachment = TestResult["attachments"][number];

function isMapping(value: unknown): value is Mapping {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tryRun(command: string, args: readonly string[]): string | null {
  try {
    return execFileSync(command, args, { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function parseJson(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return text;
  }
}

function imageRecord(): unknown {
  const output = tryRun("docker", ["compose", "--profile", "prod-like", "images", "--format", "json"]);
  if (output === null || output === "") {
    return "not collected (no local compose stack) - record the deployed image digests from the release (GitOps PR)";
  }
  return parseJson(output);
}

// Terminal colour codes do not belong in audit records.
const stripAnsi = (text: string): string => text.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "");

function fileName(attachment: Attachment): string {
  if (path.extname(attachment.name) !== "") return attachment.name;
  const fromPath = attachment.path === undefined ? "" : path.extname(attachment.path);
  return `${attachment.name}${fromPath}`;
}

/** Writes one attachment into the evidence folder; returns [attachment name, file name] or nothing. */
function storeAttachment(dir: string, attachment: Attachment): [string, string][] {
  const target = fileName(attachment);
  if (attachment.body !== undefined) {
    writeFileSync(path.join(dir, target), attachment.body);
    return [[attachment.name, target]];
  }
  if (attachment.path !== undefined && existsSync(attachment.path)) {
    copyFileSync(attachment.path, path.join(dir, target));
    return [[attachment.name, target]];
  }
  return [];
}

/** The step/check record attached by the gxp fixture, or an empty mapping when it is missing. */
function scenarioRecord(result: TestResult): Mapping {
  const body = result.attachments.find((a) => a.name === "gxp-record")?.body;
  if (body === undefined) return {};
  const parsed = parseJson(body.toString("utf8"));
  return isMapping(parsed) ? parsed : {};
}

class GxpReporter implements Reporter {
  private readonly runId = process.env.GXP_RUN_ID ?? "unknown-run";
  private readonly runDir = path.join(RUNS_DIR, this.runId);
  private run: Mapping = {};

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    mkdirSync(this.runDir, { recursive: true });
    this.run = {
      runId: this.runId,
      status: "running",
      startedAt: new Date().toISOString(),
      executedBy: process.env.GXP_EXECUTED_BY ?? "automation",
      baseURL: config.projects[0]?.use.baseURL ?? "",
      scenarios: suite.allTests().length,
      git: { commit: tryRun("git", ["rev-parse", "HEAD"]), dirty: (tryRun("git", ["status", "--porcelain"]) ?? "") !== "" },
      host: { os: `${os.type()} ${os.release()} ${os.arch()}`, node: process.version, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      playwright: config.version,
      projects: config.projects.map((p) => ({ name: p.name, browser: p.use.browserName ?? "chromium", viewport: p.use.viewport ?? null })),
      images: imageRecord(),
    };
    this.save();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const scenarioId = /^(TS-\d+)/.exec(test.title)?.[1] ?? test.title;
    const project = test.parent.project()?.name ?? "default";
    const dir = path.join(this.runDir, scenarioId, project);
    mkdirSync(dir, { recursive: true });
    const evidence = result.attachments.filter((a) => a.name !== "gxp-record");
    const files = Object.fromEntries(evidence.flatMap((a) => storeAttachment(dir, a)));
    const errors = result.errors.map((e) => stripAnsi(e.message ?? ""));
    const outcome = { project, status: result.status, durationMs: result.duration, retry: result.retry, errors, attachments: files };
    writeFileSync(path.join(dir, "record.json"), JSON.stringify({ ...scenarioRecord(result), ...outcome }, null, 2));
  }

  onEnd(result: FullResult): void {
    this.run = { ...this.run, status: result.status, finishedAt: new Date().toISOString() };
    this.save();
    writeFileSync(path.join(RUNS_DIR, "LATEST"), `${this.runId}\n`);
  }

  private save(): void {
    writeFileSync(path.join(this.runDir, "run.json"), JSON.stringify(this.run, null, 2));
  }
}

export default GxpReporter;
