const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');

(async () => {
  await connectDB();
  app.listen(env.PORT, () => console.log(`API listening on :${env.PORT}`));
})().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
