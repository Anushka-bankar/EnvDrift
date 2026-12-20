const mongoose = require('mongoose');
const Project = require('../models/Project');
const ComparisonHistory = require('../models/ComparisonHistory');
const AnalysisReport = require('../models/AnalysisReport');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/respond');
const { getOwnedEnvironment, latestConfig } = require('../services/ownership');
const { normalizeRules } = require('../services/rules');
const { compareConfigs } = require('../services/comparisonEngine');
const { buildAnalysis } = require('../services/reportBuilder');

exports.create = asyncHandler(async (req, res) => {
  const { sourceEnvironmentId, targetEnvironmentId, rules: ruleOverride } = req.valid.body;
  if (sourceEnvironmentId === targetEnvironmentId) throw new AppError('Choose two different environments to compare', 400);

  const [srcEnv, tgtEnv] = await Promise.all([
    getOwnedEnvironment(sourceEnvironmentId, req.user._id),
    getOwnedEnvironment(targetEnvironmentId, req.user._id),
  ]);
  if (String(srcEnv.project) !== String(tgtEnv.project)) throw new AppError('Both environments must belong to the same project', 400);

  const project = await Project.findById(srcEnv.project);
  const [srcCfg, tgtCfg] = await Promise.all([latestConfig(srcEnv), latestConfig(tgtEnv)]);
  const rules = normalizeRules({ ...normalizeRules(project.rules), ...(ruleOverride || {}) });

  const { findings, passedChecks, consistentKeys } = compareConfigs({
    source: srcCfg, target: tgtCfg, rules, sourceName: srcEnv.name, targetName: tgtEnv.name, targetType: tgtEnv.type,
  });
  const analysis = buildAnalysis({ findings, passedChecks });

  const side = (env, cfg) => ({ environment: env._id, name: env.name, type: env.type, configVersion: cfg.version });
  const history = new ComparisonHistory({
    user: req.user._id, project: project._id, projectName: project.name,
    source: side(srcEnv, srcCfg), target: side(tgtEnv, tgtCfg),
    issueCount: analysis.summary.issueCount, score: analysis.score.value, status: analysis.score.status,
  });
  const report = new AnalysisReport({
    user: req.user._id, project: project._id, comparison: history._id, projectName: project.name,
    source: { ...side(srcEnv, srcCfg), fileName: srcCfg.fileName },
    target: { ...side(tgtEnv, tgtCfg), fileName: tgtCfg.fileName },
    rules, consistentKeys, ...analysis,
  });
  history.report = report._id;
  await report.save();
  await history.save();
  ok(res, { comparison: history, report }, 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { projectId, page, limit } = req.valid.query;
  const filter = { user: req.user._id, ...(projectId && { project: projectId }) };
  const [items, total] = await Promise.all([
    ComparisonHistory.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ComparisonHistory.countDocuments(filter),
  ]);
  ok(res, { comparisons: items }, 200, { meta: { page, limit, total } });
});

exports.get = asyncHandler(async (req, res) => {
  const comparison = await ComparisonHistory.findOne({ _id: req.params.id, user: req.user._id });
  if (!comparison) throw new AppError('Comparison not found', 404);
  const report = await AnalysisReport.findOne({ _id: comparison.report, user: req.user._id });
  ok(res, { comparison, report });
});

exports.remove = asyncHandler(async (req, res) => {
  const comparison = await ComparisonHistory.findOne({ _id: req.params.id, user: req.user._id });
  if (!comparison) throw new AppError('Comparison not found', 404);
  await Promise.all([AnalysisReport.deleteOne({ _id: comparison.report }), comparison.deleteOne()]);
  ok(res, { message: 'Comparison deleted' });
});
