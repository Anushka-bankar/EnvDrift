const path = require('path');
const AppError = require('./AppError');

const CONFIG_MAX_BYTES = 256 * 1024;
const SOURCE_MAX_BYTES = 512 * 1024;
const SOURCE_EXTS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];

// .env, .env.production, .env.example, production.env, config.json ...
function configFormat(fileName) {
  const base = path.basename(fileName || '').toLowerCase();
  if (base.endsWith('.json')) return 'json';
  if (base === '.env' || base.startsWith('.env.') || base.endsWith('.env')) return 'env';
  return null;
}

function safeName(fileName) {
  return path.basename(String(fileName || '')).replace(/[^\w.\- ]/g, '_').slice(0, 120);
}

function decodeBuffer(buf) {
  if (buf.includes(0)) throw new AppError('File appears to be binary, not text', 400);
  return buf.toString('utf8');
}

const configFileFilter = (req, file, cb) =>
  configFormat(file.originalname) ? cb(null, true)
    : cb(new AppError('Unsupported file type. Use .env, .env.example, .env.<name> or .json files', 400));

const sourceFileFilter = (req, file, cb) =>
  SOURCE_EXTS.includes(path.extname(file.originalname).toLowerCase()) ? cb(null, true)
    : cb(new AppError(`Unsupported source file. Supported: ${SOURCE_EXTS.join(', ')}`, 400));

module.exports = { CONFIG_MAX_BYTES, SOURCE_MAX_BYTES, SOURCE_EXTS, configFormat, safeName, decodeBuffer, configFileFilter, sourceFileFilter };
