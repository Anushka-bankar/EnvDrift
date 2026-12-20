const Project = require('../models/Project');
const Environment = require('../models/Environment');
const ConfigurationMetadata = require('../models/ConfigurationMetadata');
const ComparisonHistory = require('../models/ComparisonHistory');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/respond');
const { getOwnedProject } = require('../services/ownership');
const { DEFAULT_RULES, normalizeRules } = require('../services/rules');
const { deleteProjectData } = require('../services/cascade');

const cap = (s) => s[0].toUpperCase() + s.slice(1);

exports.create = asyncHandler(async (req, res) => {
  const { createDefaultEnvironments = true, rules, ...rest } = req.valid.body;
  const project = await Project.create({ ...rest, user: req.user._id, rules: { ...DEFAULT_RULES, ...(rules || {}) } });
  let environments = [];
  if (createDefaultEnvironments) {
    environments = await Environment.insertMany(
      ['development', 'staging', 'production'].map((type) => ({ user: req.user._id, project: project._id, type, name: cap(type) }))
    );
  }
  ok(res, { project, environments }, 201);
});

exports.list = asyncHandler(async (req, res) => {
  const projects = await Project.find({ user: req.user._id }).sort({ updatedAt: -1 });
  const ids = projects.map((p) => p._id);
  const [counts, last] = await Promise.all([
    Environment.aggregate([{ $match: { project: { $in: ids } } }, { $group: { _id: '$project', n: { $sum: 1 } } }]),
    ComparisonHistory.aggregate([
      { $match: { project: { $in: ids } } }, { $sort: { createdAt: -1 } },
      { $group: { _id: '$project', score: { $first: '$score' }, status: { $first: '$status' }, at: { $first: '$createdAt' } } },
    ]),
  ]);
  const cMap = new Map(counts.map((c) => [String(c._id), c.n]));
  const lMap = new Map(last.map((l) => [String(l._id), l]));
  ok(res, {
    projects: projects.map((p) => ({
      ...p.toJSON(),
      environmentCount: cMap.get(String(p._id)) || 0,
      lastAnalysis: lMap.has(String(p._id)) ? { score: lMap.get(String(p._id)).score, status: lMap.get(String(p._id)).status, at: lMap.get(String(p._id)).at } : null,
    })),
  });
});

exports.get = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  const [environments, latest, recent] = await Promise.all([
    Environment.find({ project: project._id }).sort({ createdAt: 1 }),
    ConfigurationMetadata.aggregate([
      { $match: { project: project._id } }, { $sort: { version: -1 } },
      { $group: { _id: '$environment', version: { $first: '$version' }, fileName: { $first: '$fileName' }, keyCount: { $first: '$keyCount' }, uploadedAt: { $first: '$createdAt' }, versions: { $sum: 1 } } },
    ]),
    ComparisonHistory.find({ project: project._id }).sort({ createdAt: -1 }).limit(5),
  ]);
  const lMap = new Map(latest.map((l) => [String(l._id), { version: l.version, fileName: l.fileName, keyCount: l.keyCount, uploadedAt: l.uploadedAt, versions: l.versions }]));
  ok(res, {
    project: { ...project.toJSON(), rules: normalizeRules(project.rules) },
    environments: environments.map((e) => ({ ...e.toJSON(), latestConfig: lMap.get(String(e._id)) || null })),
    recentComparisons: recent,
  });
});

exports.update = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  const { rules, ...rest } = req.valid.body;
  project.set(rest);
  if (rules) project.rules = { ...project.rules.toObject(), ...rules };
  await project.save();
  ok(res, { project });
});

exports.remove = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  await deleteProjectData(project);
  ok(res, { message: 'Project deleted' });
});
