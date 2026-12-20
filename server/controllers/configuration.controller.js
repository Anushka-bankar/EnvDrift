const multer = require('multer');
const ConfigurationMetadata = require('../models/ConfigurationMetadata');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/respond');
const { getOwnedEnvironment } = require('../services/ownership');
const { describeEntries } = require('../services/configDescriber');
const { parseConfig } = require('../utils/parsers');
const { CONFIG_MAX_BYTES, configFormat, safeName, decodeBuffer, configFileFilter } = require('../utils/files');
const { configJson } = require('../validators');

exports.uploadMiddleware = multer({
  storage: multer.memoryStorage(), // file lives only in RAM for the duration of the request
  limits: { fileSize: CONFIG_MAX_BYTES, files: 1, fields: 5 },
  fileFilter: configFileFilter,
}).single('file');

exports.create = asyncHandler(async (req, res) => {
  const environment = await getOwnedEnvironment(req.params.id, req.user._id);

  let fileName, content;
  if (req.file) {
    fileName = safeName(req.file.originalname);
    content = decodeBuffer(req.file.buffer);
  } else if (req.body && req.body.content !== undefined) {
    ({ fileName, content } = configJson.parse(req.body));
    fileName = safeName(fileName);
    if (!configFormat(fileName)) throw new AppError('Unsupported file type. Use .env, .env.example, .env.<name> or .json', 400);
  } else {
    throw new AppError('No file provided. Upload a "file" or send { fileName, content }', 400);
  }

  const format = configFormat(fileName);
  const parsed = parseConfig(content, format); // throws 400 for empty / invalid / binary
  content = null; // drop the only reference to raw text; below we persist metadata only

  const last = await ConfigurationMetadata.findOne({ environment: environment._id }).sort({ version: -1 }).select('version');
  const doc = await ConfigurationMetadata.create({
    user: req.user._id, project: environment.project, environment: environment._id,
    version: (last ? last.version : 0) + 1,
    fileName, format,
    keyCount: parsed.entries.length,
    duplicateKeys: parsed.duplicates,
    warnings: parsed.warnings,
    variables: describeEntries(parsed.entries),
  });
  ok(res, { configuration: doc }, 201);
});

exports.list = asyncHandler(async (req, res) => {
  const environment = await getOwnedEnvironment(req.params.id, req.user._id);
  const [configurations, latest] = await Promise.all([
    ConfigurationMetadata.find({ environment: environment._id }).select('-variables').sort({ version: -1 }).limit(50),
    ConfigurationMetadata.findOne({ environment: environment._id }).sort({ version: -1 }),
  ]);
  ok(res, { configurations, latest });
});
