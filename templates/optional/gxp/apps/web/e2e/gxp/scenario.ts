// Loads and validates scenario YAML files (validation/scenarios) and resolves expected values.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "yaml";

import { REPO_ROOT, VALIDATION_DIR } from "./paths";
import type { DataCheck, ExpectedValue, Scenario, ScenarioStep, TestDataRecord } from "./types";

type Mapping = Record<string, unknown>;

function isMapping(value: unknown): value is Mapping {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${field} must be a non-empty string`);
  return value;
}

function list(value: unknown, field: string): unknown[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be a list`);
  const items: unknown[] = value;
  return items;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], field: string): T {
  const hit = options.find((option) => option === value);
  if (hit === undefined) throw new Error(`${field} must be one of ${options.join(", ")}`);
  return hit;
}

function parseStep(raw: unknown, index: number): ScenarioStep {
  if (!isMapping(raw)) throw new Error(`steps[${String(index)}] must be a mapping`);
  return { id: text(raw.id, "step id"), action: text(raw.action, "step action"), expected: text(raw.expected, "step expected") };
}

function parseExpected(raw: unknown, field: string): ExpectedValue {
  if (!isMapping(raw)) throw new Error(`${field} must be a mapping with equals, contains or matches`);
  const expected: ExpectedValue = {
    ...(typeof raw.equals === "string" ? { equals: raw.equals } : {}),
    ...(typeof raw.contains === "string" ? { contains: raw.contains } : {}),
    ...(typeof raw.matches === "string" ? { matches: raw.matches } : {}),
  };
  if (Object.keys(expected).length !== 1) throw new Error(`${field} needs exactly one of equals, contains or matches`);
  return expected;
}

function parseCheck(raw: unknown, index: number): DataCheck {
  if (!isMapping(raw)) throw new Error(`dataChecks[${String(index)}] must be a mapping`);
  const id = text(raw.id, "check id");
  return { id, description: text(raw.description, `${id} description`), expected: parseExpected(raw.expected, `${id} expected`) };
}

function parseScenario(raw: unknown, source: string): Scenario {
  if (!isMapping(raw)) throw new Error(`${source}: a scenario must be a mapping`);
  return {
    id: text(raw.id, "id"),
    title: text(raw.title, "title"),
    urs: list(raw.urs, "urs").map((u) => text(u, "urs item")),
    risk: oneOf(raw.risk, ["high", "medium", "low"] as const, "risk"),
    rigour: oneOf(raw.rigour, ["scripted", "unscripted"] as const, "rigour"),
    objective: text(raw.objective, "objective"),
    preconditions: list(raw.preconditions, "preconditions").map((p) => text(p, "precondition")),
    testData: list(raw.testData, "testData").map((t) => text(t, "testData item")),
    steps: list(raw.steps, "steps").map(parseStep),
    dataChecks: list(raw.dataChecks, "dataChecks").map(parseCheck),
  };
}

export function loadScenario(id: string): Scenario {
  const dir = path.join(VALIDATION_DIR, "scenarios");
  const file = readdirSync(dir).find((name) => name.startsWith(`${id}-`) && name.endsWith(".yaml"));
  if (file === undefined) throw new Error(`No scenario file for ${id} in validation/scenarios`);
  return parseScenario(parse(readFileSync(path.join(dir, file), "utf8")), file);
}

export function loadSystem(): Readonly<Record<string, string>> {
  const raw: unknown = parse(readFileSync(path.join(VALIDATION_DIR, "system.yaml"), "utf8"));
  if (!isMapping(raw)) throw new Error("validation/system.yaml must be a mapping");
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export function resolveExpected(expected: ExpectedValue, system: Readonly<Record<string, string>>): ExpectedValue {
  const fill = (value: string | undefined): string | undefined =>
    value?.replace(/\{\{system\.(\w+)\}\}/g, (_match: string, key: string) => system[key] ?? `{{system.${key}}}`);
  const equals = fill(expected.equals);
  const contains = fill(expected.contains);
  const matches = fill(expected.matches);
  return { ...(equals === undefined ? {} : { equals }), ...(contains === undefined ? {} : { contains }), ...(matches === undefined ? {} : { matches }) };
}

export function describeExpected(expected: ExpectedValue): string {
  if (expected.equals !== undefined) return `equals "${expected.equals}"`;
  if (expected.contains !== undefined) return `contains "${expected.contains}"`;
  return `matches /${expected.matches ?? ""}/`;
}

export function meetsExpected(expected: ExpectedValue, actual: string): boolean {
  if (expected.equals !== undefined) return actual === expected.equals;
  if (expected.contains !== undefined) return actual.includes(expected.contains);
  return new RegExp(expected.matches ?? "").test(actual);
}

export function hashTestData(files: readonly string[]): TestDataRecord[] {
  return files.map((file) => ({
    path: file,
    sha256: createHash("sha256").update(readFileSync(path.join(REPO_ROOT, file))).digest("hex"),
  }));
}
