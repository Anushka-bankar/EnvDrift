// Every lookup is scoped by user: other people's resources look like "not found".
const Project = require('../models/Project');
const Environment = require('../models/Environment');
const ConfigurationMetadata = require('../models/ConfigurationMetadata');
const AppError = require('../utils/AppError');

async function getOwnedProject(id, userId) {
  const p = await Project.findOne({ _id: id, user: userId });
  if (!p) throw new AppError('Project not found', 404);
  return p;
}
async function getOwnedEnvironment(id, userId) {
  const e = await Environment.findOne({ _id: id, user: userId });
  if (!e) throw new AppError('Environment not found', 404);
  return e;
}
async function latestConfig(environment) {
  const cfg = await ConfigurationMetadata.findOne({ environment: environment._id }).sort({ version: -1 });
  if (!cfg) throw new AppError(`No configuration uploaded for "${environment.name}". Upload a .env or JSON file first`, 400);
  return cfg;
}
module.exports = { getOwnedProject, getOwnedEnvironment, latestConfig };
