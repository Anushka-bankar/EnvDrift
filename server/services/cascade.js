const Environment = require('../models/Environment');
const ConfigurationMetadata = require('../models/ConfigurationMetadata');
const ComparisonHistory = require('../models/ComparisonHistory');
const AnalysisReport = require('../models/AnalysisReport');

async function deleteEnvironmentData(envIds) {
  const filter = { $or: [{ 'source.environment': { $in: envIds } }, { 'target.environment': { $in: envIds } }] };
  await Promise.all([
    ConfigurationMetadata.deleteMany({ environment: { $in: envIds } }),
    ComparisonHistory.deleteMany(filter),
    AnalysisReport.deleteMany(filter),
  ]);
  await Environment.deleteMany({ _id: { $in: envIds } });
}

async function deleteProjectData(project) {
  await Promise.all([
    Environment.deleteMany({ project: project._id }),
    ConfigurationMetadata.deleteMany({ project: project._id }),
    ComparisonHistory.deleteMany({ project: project._id }),
    AnalysisReport.deleteMany({ project: project._id }),
  ]);
  await project.deleteOne();
}

module.exports = { deleteEnvironmentData, deleteProjectData };
