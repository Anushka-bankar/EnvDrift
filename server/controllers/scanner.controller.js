const multer = require('multer');
const AnalysisReport = require('../models/AnalysisReport');
const ComparisonHistory = require('../models/ComparisonHistory');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/respond');
const { getOwnedEnvironment, latestConfig } = require('../services/ownership');
const { scanSources, scanToFindings } = require('../services/scanner');
const { buildAnalysis } = require('../services/reportBuilder');
const { SOURCE_MAX_BYTES, SOURCE_EXTS, safeName, decodeBuffer, sourceFileFilter } = require('../utils/files');
const { scanJson } = require('../validators');
const path = require('path');

exports.uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: SOURCE_MAX_BYTES, files: 25, fields: 10 },
  fileFilter: sourceFileFilter,
}).array('files', 25);

exports.analyze = asyncHandler(async (req, res) => {
  const body = scanJson.parse({ ...req.body, sources: typeof req.body?.sources === 'string' ? undefined : req.body?.sources });
  const environment = await getOwnedEnvironment(body.environmentId, req.user._id);

  const sources = [];
  for (const f of req.files || []) sources.push({ fileName: safeName(f.originalname), content: decodeBuffer(f.buffer) });
  for (const s of body.sources || []) {
    if (!SOURCE_EXTS.includes(path.extname(s.fileName).toLowerCase())) throw new AppError(`Unsupported source file: ${safeName(s.fileName)}`, 400);
    sources.push({ fileName: safeName(s.fileName), content: s.content });
  }
  if (!sources.length) throw new AppError('Provide at least one source file (files upload or pasted sources)', 400);
  if (sources.length > 25) throw new AppError('Too many files (max 25)', 400);

  const cfg = await latestConfig(environment);
  const scan = scanSources(sources, cfg.variables.map((v) => v.name));
  // sources go out of scope here; nothing about the code itself is persisted

  let report = null;
  if (body.reportId) {
    const doc = await AnalysisReport.findOne({ _id: body.reportId, user: req.user._id });
    if (!doc) throw new AppError('Report not found', 404);
    if (String(doc.target.environment) !== String(environment._id)) throw new AppError('Report belongs to a different target environment', 400);

    const base = doc.toObject();
    const keep = base.findings.filter((f) => f.category !== 'source');
    const alreadyMissing = new Set(keep.filter((f) => f.category === 'missing').map((f) => f.key));
    const sf = scanToFindings(scan, alreadyMissing);
    const analysis = buildAnalysis({
      findings: [...keep, ...sf.findings],
      passedChecks: [...base.passedChecks.filter((c) => c.origin !== 'source'), ...sf.passedChecks],
    });
    doc.set({ ...analysis, sourceScan: { scannedAt: new Date(), fileNames: sources.map((s) => s.fileName), stats: scan.stats, limitations: scan.limitations } });
    await doc.save();
    await ComparisonHistory.updateOne({ _id: doc.comparison }, { issueCount: analysis.summary.issueCount, score: analysis.score.value, status: analysis.score.status });
    report = doc;
  }
  ok(res, { environment: { id: environment.id, name: environment.name, configVersion: cfg.version }, scan, report });
});
