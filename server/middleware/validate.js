const AppError = require('../utils/AppError');
const OID = /^[a-f\d]{24}$/i;

// validate(schema, 'body' | 'query') -> req.valid.body / req.valid.query
const validate = (schema, source = 'body') => (req, res, next) => {
  req.valid = req.valid || {};
  req.valid[source] = schema.parse(source === 'body' ? req.body ?? {} : req[source]);
  next();
};

const objectIdParam = (...names) => (req, res, next) => {
  for (const n of names) if (!OID.test(req.params[n] || '')) return next(new AppError('Invalid id', 400));
  next();
};

module.exports = { validate, objectIdParam, OID };
