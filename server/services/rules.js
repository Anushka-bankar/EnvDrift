const { z } = require('zod');

const NAME = z.string().trim().regex(/^[A-Za-z_][A-Za-z0-9_.-]*$/, 'Invalid variable name').max(100);
const list = z.array(NAME).max(200).transform((a) => [...new Set(a)]);

const rulesSchema = z.object({
  required: list.optional(),
  consistent: list.optional(),
  environmentSpecific: list.optional(),
});

const DEFAULT_RULES = {
  required: ['NODE_ENV', 'DATABASE_URL', 'JWT_SECRET'],
  consistent: [],
  environmentSpecific: ['DATABASE_URL', 'API_URL', 'NODE_ENV', 'DEBUG', 'CORS_ORIGIN', 'PORT', 'JWT_SECRET', 'PAYMENT_API_KEY'],
};

function normalizeRules(r) {
  const src = r && typeof r.toObject === 'function' ? r.toObject() : r || {};
  const has = (k) => Array.isArray(src[k]) && src[k].length > 0;
  return {
    required: has('required') ? src.required : DEFAULT_RULES.required,
    consistent: Array.isArray(src.consistent) ? src.consistent : DEFAULT_RULES.consistent,
    environmentSpecific: Array.isArray(src.environmentSpecific) && src.environmentSpecific.length ? src.environmentSpecific : DEFAULT_RULES.environmentSpecific,
  };
}

module.exports = { rulesSchema, DEFAULT_RULES, normalizeRules };
