// Keyed fingerprint of a config value. Lets us ask "are these two values equal?"
// without ever storing the value. HMAC with a server-side key means a leaked
// database alone cannot be used to brute-force low-entropy values offline.
const crypto = require('crypto');
const env = require('../config/env');

const key = crypto.createHash('sha256').update(`envdrift:fp:${env.JWT_SECRET || 'dev-only'}`).digest();

module.exports = function fingerprint(name, value) {
  return crypto.createHmac('sha256', key).update(`${name}\0${value}`).digest('hex').slice(0, 32);
};
