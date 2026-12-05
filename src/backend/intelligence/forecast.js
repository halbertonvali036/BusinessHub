import { cents, round } from './context.js';

const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const sampleDeviation = (values, mean) => Math.sqrt(
  values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));

/** Use recorded monthly posted expenses only. Missing months are unknown, not
 * zero. A conditional one-step prediction is offered only when a full year
 * exists and a simple chronological holdout supports a constant-level model. */
export function forecast(context, evidence) {
  if (!['admin', 'finance'].includes(context.role)) return { status: 'restricted', reason: 'Finance access required.' };
  const current = new Date(context.now);
  const year = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 12 + i, 1)).toISOString().slice(0, 7));
  const monthTotals = new Map();
  const rows = context.workspace.transactions.filter((t) =>
    t.status === 'posted' && t.type === 'expense' && year.includes(t.date.slice(0, 7)) &&
    (!context.query.department || t.departmentId === context.query.department));
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    monthTotals.set(month, (monthTotals.get(month) ?? 0) + cents(row.amount));
  }
  const months = year.slice(-6);
  const missing = months.filter((m) => !monthTotals.has(m));
  if (missing.length) return {
    status: 'insufficient-data', reason: 'At least one posted expense in each of six completed months is required.',
    missingMonths: missing, prediction: null,
  };
  const totals = months.map((m) => monthTotals.get(m) / 100);
  const mean = average(totals);
  const sd = sampleDeviation(totals, mean);
  const history = year.map((month) => monthTotals.has(month) ? monthTotals.get(month) / 100 : null);
  const checked = history.every((value) => value !== null);
  let prediction = null;
  let holdout = null;
  if (checked) {
    const training = history.slice(0, 6);
    const trainingMean = average(training);
    const levelError = average(totals.map((actual) => Math.abs(actual - trainingMean)));
    const persistenceError = average(totals.map((actual, i) => Math.abs(actual - (i ? totals[i - 1] : training[5]))));
    const annualMean = average(history);
    const annualSd = sampleDeviation(history, annualMean);
    holdout = {
      trainingMonths: year.slice(0, 6), testMonths: months,
      constantLevelMAEUSD: round(levelError), previousMonthMAEUSD: round(persistenceError),
      meanShiftUSD: round(Math.abs(mean - trainingMean)),
    };
    if (annualSd > 0 && levelError <= persistenceError && Math.abs(mean - trainingMean) <= annualSd) {
      // Student-t predictive interval for a single Normal observation with
      // unknown mean/variance, n=12 (11 degrees of freedom). Nominal coverage
      // is conditional on the model, not empirically established.
      const margin = 2.201 * annualSd * Math.sqrt(1 + 1 / history.length);
      prediction = {
        month: current.toISOString().slice(0, 7), estimateUSD: round(annualMean),
        nominal95IntervalUSD: [round(Math.max(0, annualMean - margin)), round(annualMean + margin)],
        method: 'Constant-level monthly mean and Student-t prediction interval (df=11)',
        confidence: 'Conditional, uncalibrated: independent, stable, approximately Normal months assumed.',
        sourceMonths: year, totalsUSD: history,
      };
    }
  }
  const supporting = checked ? rows : rows.filter((t) => months.includes(t.date.slice(0, 7)));
  return {
    status: prediction ? 'conditional-estimate' : 'descriptive-baseline', method: 'Six-month mean of recorded posted expenses',
    monthlyBaselineUSD: round(mean), historicalDispersionUSD: [round(Math.max(0, mean - 2 * sd)), round(mean + 2 * sd)],
    months, totalsUSD: totals, observations: supporting.length, confidence: 'Uncalibrated; completeness and stationarity are not verified.',
    holdout, prediction,
    reason: prediction ? null : checked
      ? 'No estimate: model guardrails failed or the recorded totals have zero variance.'
      : 'No estimate: twelve complete months of recorded expenses are required.',
    assumptions: ['Recorded ledger entries may be incomplete.', 'No seasonality, causal effects or future commitments modeled.',
      'Mean ± two sample standard deviations is descriptive dispersion, not a probability interval.',
      'Any conditional estimate refers to the entire current month and does not incorporate current-month entries or seasonality.'],
    evidence: supporting.slice(0, 50).map((r) => evidence.add('transaction', r, ['date', 'amount', 'type', 'status'])),
    evidenceTruncated: supporting.length > 50,
  };
}
