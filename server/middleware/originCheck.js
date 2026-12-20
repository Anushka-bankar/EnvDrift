// CSRF defence-in-depth for cookie auth: state-changing browser requests must come
// from our own frontend origin. (Requests without Origin, e.g. curl/Postman, are not browsers.)
const env = require('../config/env');
const AppError = require('../utils/AppError');

module.exports = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !env.clientOrigins.includes(origin)) return next(new AppError('Origin not allowed', 403));
  next();
};
