// Shared helpers for the GAMP 5 scripts (scenario check, package builder, package verifier).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { parse } from "yaml";

export const ROOT = process.cwd();
export const VALIDATION = path.join(ROOT, "validation");
export const RUNS = path.join(VALIDATION, "evidence", "runs");
export const PACKAGES = path.join(VALIDATION, "packages");

export function readYaml(file) {
  return parse(readFileSync(file, "utf8"));
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

export function loadValidation() {
  const system = readYaml(path.join(VALIDATION, "system.yaml")) ?? {};
  const urs = readYaml(path.join(VALIDATION, "requirements", "urs.yaml"))?.requirements ?? [];
  const risks = readYaml(path.join(VALIDATION, "risk", "risk-assessment.yaml"))?.risks ?? [];
  const scenarioDir = path.join(VALIDATION, "scenarios");
  const scenarios = existsSync(scenarioDir)
    ? readdirSync(scenarioDir)
        .filter((f) => f.endsWith(".yaml"))
        .sort()
        .map((file) => ({ file, ...readYaml(path.join(scenarioDir, file)) }))
    : [];
  return { system, urs, risks, scenarios };
}

export function riskClass({ severity, probability, detectability }) {
  if (severity === 3 && (probability >= 2 || detectability >= 2)) return "high";
  if (severity === 1 && probability === 1 && detectability === 1) return "low";
  return "medium";
}

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
