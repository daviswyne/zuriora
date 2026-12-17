// Pilot results: turns the anonymous per-student rows from the database
// (pilot_summary) into the numbers shown on the page and in the CSV.
// Pure functions, no database access, safe to import anywhere.

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const round1 = (v) => (v === null ? null : Math.round(v * 10) / 10);

export function normaliseRows(rows) {
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    label: String(r.label ?? ''),
    attempts: num(r.attempts) ?? 0,
    first3: num(r.first3),
    last3: num(r.last3),
    change: num(r.change),
    plans: num(r.plans) ?? 0,
    recovered: num(r.recovered) ?? 0,
    baseline: num(r.baseline),
    bestRetest: num(r.best_retest ?? r.bestRetest),
  }));
}

export function summarizePilot(inputRows) {
  const rows = normaliseRows(inputRows);
  const paired = rows.filter((r) => r.first3 !== null && r.last3 !== null);
  const changes = paired.map((r) => r.last3 - r.first3);
  const withPlan = rows.filter((r) => r.plans > 0);
  const retested = withPlan.filter((r) => r.baseline !== null && r.bestRetest !== null);
  const plansTotal = rows.reduce((a, r) => a + r.plans, 0);
  const recoveredTotal = rows.reduce((a, r) => a + r.recovered, 0);

  return {
    students: rows.length,
    quizzes: rows.reduce((a, r) => a + r.attempts, 0),
    pairedStudents: paired.length,
    avgFirst3: round1(mean(paired.map((r) => r.first3))),
    avgLast3: round1(mean(paired.map((r) => r.last3))),
    avgChange: round1(mean(changes)),
    improvedStudents: changes.filter((c) => c > 0).length,
    improvedShare: paired.length ? Math.round((100 * changes.filter((c) => c > 0).length) / paired.length) : null,
    strictStudents: withPlan.length,
    strictPlans: plansTotal,
    strictRecovered: recoveredTotal,
    avgBaseline: round1(mean(retested.map((r) => r.baseline))),
    avgBestRetest: round1(mean(retested.map((r) => r.bestRetest))),
    retestedStudents: retested.length,
  };
}

export function pilotCsv(inputRows) {
  const rows = normaliseRows(inputRows);
  const cell = (v) => (v === null ? '' : String(v));
  const lines = ['student,quizzes,first3_average,latest3_average,change,strict_plans,strict_recovered,baseline,best_retest'];
  for (const r of rows) {
    lines.push([r.label, r.attempts, cell(r.first3), cell(r.last3), cell(r.change), r.plans, r.recovered, cell(r.baseline), cell(r.bestRetest)].join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
