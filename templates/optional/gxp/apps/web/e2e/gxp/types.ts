// Shapes shared by the GAMP 5 fixture, the evidence reporter and (as JSON) the package builder.

type Risk = "high" | "medium" | "low";
type Rigour = "scripted" | "unscripted";
export type Outcome = "passed" | "failed";

export interface ExpectedValue {
  readonly equals?: string;
  readonly contains?: string;
  readonly matches?: string;
}

export interface ScenarioStep {
  readonly id: string;
  readonly action: string;
  readonly expected: string;
}

export interface DataCheck {
  readonly id: string;
  readonly description: string;
  readonly expected: ExpectedValue;
}

export interface Scenario {
  readonly id: string;
  readonly title: string;
  readonly urs: readonly string[];
  readonly risk: Risk;
  readonly rigour: Rigour;
  readonly objective: string;
  readonly preconditions: readonly string[];
  readonly testData: readonly string[];
  readonly steps: readonly ScenarioStep[];
  readonly dataChecks: readonly DataCheck[];
}

interface StepRecord {
  readonly id: string;
  readonly action: string;
  readonly expected: string;
  readonly actual: string | null;
  readonly status: Outcome;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly screenshot: string | null;
  readonly error?: string;
}

interface CheckRecord {
  readonly id: string;
  readonly description: string;
  readonly expected: string;
  readonly actual: string;
  readonly status: Outcome;
  readonly checkedAt: string;
}

export interface TestDataRecord {
  readonly path: string;
  readonly sha256: string;
}

export interface ScenarioRecord {
  readonly scenarioId: string;
  readonly title: string;
  readonly urs: readonly string[];
  readonly risk: Risk;
  readonly rigour: Rigour;
  readonly executedBy: string;
  readonly startedAt: string;
  finishedAt: string;
  readonly testData: readonly TestDataRecord[];
  readonly steps: StepRecord[];
  readonly checks: CheckRecord[];
  notExecuted: string[];
}
