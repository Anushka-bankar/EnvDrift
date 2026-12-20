// Turns raw findings + passed checks into the persisted report analysis (summary, score, recommendations).
const { computeScore, SEVERITY_ORDER } = require('./scoring');

function buildAnalysis({ findings, passedChecks }) {
  const sorted = [...findings].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const withIds = sorted.map((f, i) => ({ ...f, id: `F-${String(i + 1).padStart(3, '0')}` }));

  const count = (s) => withIds.filter((f) => f.severity === s).length;
  const counts = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, count(s)]));
  const issueCount = counts.critical + counts.high + counts.medium + counts.low;

  const recommendations = [];
  for (const f of withIds) {
    if (f.severity !== 'info' && f.recommendation && !recommendations.includes(f.recommendation)) recommendations.push(f.recommendation);
  }

  return {
    findings: withIds,
    passedChecks,
    summary: {
      issueCount, ...counts,
      warnings: counts.high + counts.medium + counts.low,
      passedChecks: passedChecks.length,
      totalChecks: passedChecks.length + issueCount,
    },
    score: computeScore(withIds),
    recommendations: recommendations.slice(0, 15),
  };
}

module.exports = { buildAnalysis };
