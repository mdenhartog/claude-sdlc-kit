// GAMP 5 evidence fixture: every scenario step and data check is recorded with expected and
// actual result, UTC timestamps and a full-page screenshot; the record is attached for the
// evidence reporter. Expected results come from the scenario YAML, never from the spec file.
import { expect, test as base } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

import { describeExpected, hashTestData, loadScenario, loadSystem, meetsExpected, resolveExpected } from "./scenario";
import type { Outcome, Scenario, ScenarioRecord, ScenarioStep } from "./types";

export interface Gxp {
  readonly scenario: Scenario;
  /** Runs one scenario step; `run` must return the observed actual result as text. */
  step: (stepId: string, run: () => Promise<string>) => Promise<string>;
  /** Compares an observed value with the scenario's expected value (soft: all checks are recorded). */
  check: (checkId: string, actual: string) => void;
}

const now = (): string => new Date().toISOString();

function scenarioIdFrom(title: string): string {
  const id = /^(TS-\d+)/.exec(title)?.[1];
  if (id === undefined) throw new Error(`GxP test titles must start with the scenario id (TS-nnn): "${title}"`);
  return id;
}

function newRecord(scenario: Scenario): ScenarioRecord {
  return {
    scenarioId: scenario.id,
    title: scenario.title,
    urs: scenario.urs,
    risk: scenario.risk,
    rigour: scenario.rigour,
    executedBy: process.env.GXP_EXECUTED_BY ?? "automation",
    startedAt: now(),
    finishedAt: "",
    testData: hashTestData(scenario.testData),
    steps: [],
    checks: [],
    notExecuted: [],
  };
}

async function screenshot(page: Page, testInfo: TestInfo, stepId: string): Promise<string | null> {
  const body = await page.screenshot({ fullPage: true }).catch(() => null);
  if (body === null) return null;
  const name = `${stepId}.png`;
  await testInfo.attach(name, { body, contentType: "image/png" });
  return name;
}

function makeStep(page: Page, testInfo: TestInfo, record: ScenarioRecord, scenario: Scenario): Gxp["step"] {
  const finish = async (definition: ScenarioStep, startedAt: string, actual: string | null, status: Outcome, error?: string): Promise<void> => {
    const shot = await screenshot(page, testInfo, definition.id);
    record.steps.push({ ...definition, actual, status, startedAt, finishedAt: now(), screenshot: shot, ...(error === undefined ? {} : { error }) });
  };
  return async (stepId, run) => {
    const definition = scenario.steps.find((s) => s.id === stepId);
    if (definition === undefined) throw new Error(`${stepId} is not defined in scenario ${scenario.id}`);
    const startedAt = now();
    try {
      const actual = await test.step(`${stepId} — ${definition.action}`, run);
      await finish(definition, startedAt, actual, "passed");
      return actual;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await finish(definition, startedAt, null, "failed", message.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), ""));
      throw error;
    }
  };
}

function makeCheck(record: ScenarioRecord, scenario: Scenario): Gxp["check"] {
  const system = loadSystem();
  return (checkId, actual) => {
    const definition = scenario.dataChecks.find((c) => c.id === checkId);
    if (definition === undefined) throw new Error(`${checkId} is not defined in scenario ${scenario.id}`);
    const expected = resolveExpected(definition.expected, system);
    const passed = meetsExpected(expected, actual);
    const described = describeExpected(expected);
    record.checks.push({ id: checkId, description: definition.description, expected: described, actual, status: passed ? "passed" : "failed", checkedAt: now() });
    expect.soft(passed, `${checkId} ${definition.description}: expected ${described}, actual "${actual}"`).toBe(true);
  };
}

export const test = base.extend<{ gxp: Gxp }>({
  gxp: async ({ page }, use, testInfo) => {
    const scenario = loadScenario(scenarioIdFrom(testInfo.title));
    const record = newRecord(scenario);
    await use({ scenario, step: makeStep(page, testInfo, record, scenario), check: makeCheck(record, scenario) });
    record.finishedAt = now();
    const done = new Set([...record.steps.map((s) => s.id), ...record.checks.map((c) => c.id)]);
    record.notExecuted = [...scenario.steps.map((s) => s.id), ...scenario.dataChecks.map((c) => c.id)].filter((id) => !done.has(id));
    await testInfo.attach("gxp-record", { body: Buffer.from(JSON.stringify(record, null, 2)), contentType: "application/json" });
  },
});

export { expect };
