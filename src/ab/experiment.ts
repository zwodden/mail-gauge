export interface ExperimentArm {
  recipients: number;
  events: number;
}

const Z95 = 1.959963984540054;
const MAX_RECIPIENTS = 1_000_000_000;

function arm(arm: ExperimentArm) {
  const { recipients: n, events: x } = arm;
  if (!Number.isInteger(n) || n < 1 || n > MAX_RECIPIENTS || !Number.isInteger(x) || x < 0 || x > n) {
    throw new Error("Use whole-number counts: 1 to 1 billion recipients per variant, and events from zero to recipients.");
  }
  const rate = x / n;
  const z2 = Z95 * Z95;
  const denominator = 1 + z2 / n;
  const center = (rate + z2 / (2 * n)) / denominator;
  const radius = Z95 * Math.sqrt(rate * (1 - rate) / n + z2 / (4 * n * n)) / denominator;
  return { rate, lower: x === 0 ? 0 : Math.max(0, center - radius), upper: x === n ? 1 : Math.min(1, center + radius) };
}

/** Independent binary proportions, Wilson score and Newcombe hybrid-score difference intervals. */
export function analyzeExperiment(a: ExperimentArm, b: ExperimentArm) {
  const first = arm(a);
  const second = arm(b);
  const difference = second.rate - first.rate;
  const lower = Math.max(-1, difference - Math.hypot(second.rate - second.lower, first.upper - first.rate));
  const upper = Math.min(1, difference + Math.hypot(second.upper - second.rate, first.rate - first.lower));
  return {
    a: first, b: second, difference, lower, upper,
    relativeLift: first.rate === 0 ? null : difference / first.rate,
    direction: lower > 0 ? "higher" as const : upper < 0 ? "lower" as const : "uncertain" as const,
    sparse: [a,b].some((value) => value.recipients < 30 || value.events < 5 || value.recipients - value.events < 5),
  };
}
