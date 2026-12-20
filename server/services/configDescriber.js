// Turns parsed entries into SAFE metadata. Raw values never leave this function.
const fingerprint = require('../utils/fingerprint');

const SENSITIVE_NAME = /(SECRET|PASSWORD|PASSWD|PWD|TOKEN|API[_-]?KEY|PRIVATE|CREDENTIAL|DATABASE_URL|MONGO\w*URI|_URI$|_DSN$|^DSN$|AUTH|SALT|CERT|SIGNING|ACCESS[_-]?KEY|CLIENT[_-]?SECRET)/i;
const URL_WITH_CREDS = /:\/\/[^/\s:@]+:[^@\s]+@/;
const PLACEHOLDER = /^(change[-_ ]?me|your[-_ ].*|.*[-_ ]here|<.*>|x{3,}|todo|tbd|example|secret|password|replace[-_ ]?me|placeholder|\*{3,}|test|dummy)$/i;
const LOCAL = /(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])/i;
const ENV_LABELS = { development: 'development', dev: 'development', local: 'development', test: 'development', staging: 'staging', stage: 'staging', production: 'production', prod: 'production' };

function valueType(v) {
  if (v === '') return 'empty';
  if (/^(true|false|yes|no|on|off)$/i.test(v)) return 'boolean';
  if (/^-?\d+(\.\d+)?$/.test(v)) return 'number';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return 'url';
  return 'string';
}

function describeEntry({ key, value }) {
  const type = valueType(value);
  const sensitive = SENSITIVE_NAME.test(key) || URL_WITH_CREDS.test(value);
  const parts = value.split(',').map((s) => s.trim());
  const isUrlish = value.includes('://');
  const traits = {
    length: value.length,
    isPlaceholder: value !== '' && PLACEHOLDER.test(value.trim()),
    isWildcard: parts.includes('*'),
    insecureHttp: /\bhttp:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])/i.test(value),
    hasLocalhost: isUrlish && LOCAL.test(value),
  };
  if (!sensitive) {
    traits.isTruthy = /^(true|1|yes|on)$/i.test(value);
    const label = ENV_LABELS[value.trim().toLowerCase()];
    if (label && /^(NODE_ENV|APP_ENV|ENV|ENVIRONMENT|RAILS_ENV|MODE)$/i.test(key)) traits.envLabel = label;
  }
  return {
    name: key,
    valueType: type,
    sensitive,
    empty: value === '',
    fingerprint: fingerprint(key, value),
    traits,
  };
}

const describeEntries = (entries) => entries.map(describeEntry);

module.exports = { describeEntries, describeEntry, SENSITIVE_NAME };
