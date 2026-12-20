const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { validate, objectIdParam } = require('../middleware/validate');
const v = require('../validators');
const auth = require('../controllers/auth.controller');
const projects = require('../controllers/project.controller');
const envs = require('../controllers/environment.controller');
const configs = require('../controllers/configuration.controller');
const comparisons = require('../controllers/comparison.controller');
const scanner = require('../controllers/scanner.controller');
const reports = require('../controllers/report.controller');
const dashboard = require('../controllers/dashboard.controller');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: env.NODE_ENV === 'test' ? 10000 : 20,
  skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again later.' },
});

router.use('/health', require('./health.routes'));

// public
router.post('/auth/register', authLimiter, validate(v.register), auth.register);
router.post('/auth/login', authLimiter, validate(v.login), auth.login);
router.post('/auth/logout', auth.logout);

// everything below requires a valid session
router.use(requireAuth);
router.get('/auth/me', auth.me);
router.put('/auth/profile', validate(v.profile), auth.updateProfile);
router.put('/auth/password', validate(v.password), auth.changePassword);

router.post('/projects', validate(v.projectCreate), projects.create);
router.get('/projects', projects.list);
router.get('/projects/:id', objectIdParam('id'), projects.get);
router.put('/projects/:id', objectIdParam('id'), validate(v.projectUpdate), projects.update);
router.delete('/projects/:id', objectIdParam('id'), projects.remove);

router.post('/projects/:id/environments', objectIdParam('id'), validate(v.environmentCreate), envs.create);
router.get('/projects/:id/environments', objectIdParam('id'), envs.listForProject);
router.get('/environments/:id', objectIdParam('id'), envs.get);
router.put('/environments/:id', objectIdParam('id'), validate(v.environmentUpdate), envs.update);
router.delete('/environments/:id', objectIdParam('id'), envs.remove);

router.post('/environments/:id/configurations', objectIdParam('id'), configs.uploadMiddleware, configs.create);
router.get('/environments/:id/configurations', objectIdParam('id'), configs.list);

router.post('/comparisons', validate(v.comparison), comparisons.create);
router.get('/comparisons', validate(v.listQuery, 'query'), comparisons.list);
router.get('/comparisons/:id', objectIdParam('id'), comparisons.get);
router.delete('/comparisons/:id', objectIdParam('id'), comparisons.remove);

router.post('/scanner/analyze', scanner.uploadMiddleware, scanner.analyze);

router.get('/reports', reports.list);
router.get('/reports/:id', objectIdParam('id'), reports.get);
router.get('/reports/:id/export', objectIdParam('id'), validate(v.exportQuery, 'query'), reports.export);

router.get('/dashboard/stats', dashboard.stats);

module.exports = router;
