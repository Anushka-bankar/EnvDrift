const AnalysisReport = require('../models/AnalysisReport');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/respond');
const { streamReportPdf } = require('../services/pdfReport');

async function owned(req) {
  const r = await AnalysisReport.findOne({ _id: req.params.id, user: req.user._id });
  if (!r) throw new AppError('Report not found', 404);
  return r;
}

exports.list = asyncHandler(async (req, res) => {
  const reports = await AnalysisReport.find({ user: req.user._id })
    .select('projectName source.name target.name target.type summary score.value score.status createdAt')
    .sort({ createdAt: -1 }).limit(100);
  ok(res, { reports });
});

exports.get = asyncHandler(async (req, res) => ok(res, { report: await owned(req) }));

exports.export = asyncHandler(async (req, res) => {
  const report = await owned(req);
  const { format } = req.valid.query;
  const base = `envdrift-report-${report.id}`;
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
    return streamReportPdf(report.toObject(), res);
  }
  res.setHeader('Content-Disposition', `attachment; filename="${base}.json"`);
  res.json({ exportedAt: new Date().toISOString(), tool: 'EnvDrift', note: 'Contains safe metadata and findings only; no configuration values.', report });
});
