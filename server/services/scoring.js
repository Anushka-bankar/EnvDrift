// Transparent, rule-based readiness score. No randomness, no hidden weights.
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];
const PENALTIES = { critical: 25, high: 15, medium: 7, low: 3, info: 0 };

function computeScore(findings) {
  const deductions = findings
    .filter((f) => PENALTIES[f.severity] > 0)
    .map((f) => ({
      findingId: f.id,
      severity: f.severity,
      penalty: PENALTIES[f.severity],
      reason: `${f.severity.toUpperCase()}: ${f.title}`,
    }));
  const total = deductions.reduce((s, d) => s + d.penalty, 0);
  const value = Math.max(0, 100 - total);
  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasHigh = findings.some((f) => f.severity === 'high');

  let status = 'ready';
  if (hasCritical || value < 60) status = 'attention';
  else if (hasHigh || value < 85) status = 'review';

  const verdict = {
    ready: 'No blocking configuration problems were detected. This is a configuration audit, not a guarantee that the deployment will succeed.',
    review: 'Some configuration issues should be reviewed before deploying. Address the high and medium findings first.',
    attention: 'This environment needs attention before deployment: critical issues or a low readiness score were found. Fix them before deploying.',
  }[status];

  return {
    value, max: 100, status, verdict, deductions,
    rules: SEVERITY_ORDER.map((severity) => ({ severity, penalty: PENALTIES[severity] })),
  };
}

module.exports = { computeScore, PENALTIES, SEVERITY_ORDER };
