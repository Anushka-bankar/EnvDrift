const Project = require('../models/Project');
const Environment = require('../models/Environment');
const ComparisonHistory = require('../models/ComparisonHistory');
const AnalysisReport = require('../models/AnalysisReport');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/respond');

exports.stats = asyncHandler(async (req, res) => {
  const user = req.user._id;
  const [projects, environments, comparisons, latest, recent, trend] = await Promise.all([
    Project.countDocuments({ user }),
    Environment.countDocuments({ user }),
    ComparisonHistory.countDocuments({ user }),
    // current state = most recent report per target environment (older runs would double count)
    AnalysisReport.aggregate([
      { $match: { user } }, { $sort: { createdAt: -1 } },
      { $group: { _id: '$target.environment', summary: { $first: '$summary' }, status: { $first: '$score.status' } } },
    ]),
    ComparisonHistory.find({ user }).sort({ createdAt: -1 }).limit(6),
    ComparisonHistory.find({ user }).sort({ createdAt: -1 }).limit(10).select('score createdAt projectName target.name'),
  ]);

  const sum = (k) => latest.reduce((s, r) => s + ((r.summary && r.summary[k]) || 0), 0);
  const readiness = { ready: 0, review: 0, attention: 0 };
  latest.forEach((r) => { if (readiness[r.status] !== undefined) readiness[r.status] += 1; });

  ok(res, {
    totals: { projects, environments, comparisons },
    issues: { critical: sum('critical'), warnings: sum('warnings'), high: sum('high'), medium: sum('medium'), low: sum('low'), info: sum('info') },
    severityDistribution: ['critical', 'high', 'medium', 'low', 'info'].map((s) => ({ severity: s, count: sum(s) })),
    readiness,
    scoreTrend: trend.reverse().map((t) => ({ date: t.createdAt, score: t.score, label: `${t.projectName} → ${t.target.name}` })),
    recentActivity: recent,
  });
});
