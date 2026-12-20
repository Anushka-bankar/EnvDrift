const Environment = require('../models/Environment');
const ConfigurationMetadata = require('../models/ConfigurationMetadata');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/respond');
const { getOwnedProject, getOwnedEnvironment } = require('../services/ownership');
const { deleteEnvironmentData } = require('../services/cascade');

const TYPES = ['development', 'staging', 'production'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// With {type} creates that environment; with no type creates whichever of the three standard ones are missing.
exports.create = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  const { type, name } = req.valid.body;
  const existing = new Set((await Environment.find({ project: project._id }).select('type')).map((e) => e.type));
  const wanted = type ? [type] : TYPES.filter((t) => !existing.has(t));
  if (type && existing.has(type)) throw new AppError(`This project already has a ${type} environment`, 409);
  if (!wanted.length) throw new AppError('All three standard environments already exist', 409);
  const environments = await Environment.insertMany(
    wanted.map((t) => ({ user: req.user._id, project: project._id, type: t, name: type && name ? name : cap(t) }))
  );
  ok(res, { environments }, 201);
});

exports.listForProject = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  ok(res, { environments: await Environment.find({ project: project._id }).sort({ createdAt: 1 }) });
});

exports.get = asyncHandler(async (req, res) => {
  const environment = await getOwnedEnvironment(req.params.id, req.user._id);
  const latest = await ConfigurationMetadata.findOne({ environment: environment._id }).sort({ version: -1 });
  ok(res, { environment, latestConfiguration: latest });
});

exports.update = asyncHandler(async (req, res) => {
  const environment = await getOwnedEnvironment(req.params.id, req.user._id);
  environment.name = req.valid.body.name;
  await environment.save();
  ok(res, { environment });
});

exports.remove = asyncHandler(async (req, res) => {
  const environment = await getOwnedEnvironment(req.params.id, req.user._id);
  await deleteEnvironmentData([environment._id]);
  ok(res, { message: 'Environment deleted' });
});
