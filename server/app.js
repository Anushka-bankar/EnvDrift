// Express app is built here (no listen) so tests can import it.
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const env = require('./config/env');
const originCheck = require('./middleware/originCheck');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
if (env.isProd) app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'style-src': ["'self'", 'https:', "'unsafe-inline'"],
      'font-src': ["'self'", 'https:', 'data:'],
    },
  },
}));
app.use(cors({ origin: env.clientOrigins, credentials: true }));
app.use(express.json({ limit: '300kb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: env.NODE_ENV === 'test' ? 100000 : 600, standardHeaders: true, legacyHeaders: false }));
app.use('/api', originCheck);

app.use('/api', require('./routes'));

if (env.SERVE_CLIENT === 'true') {
  const dist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html'))); // SPA fallback
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
