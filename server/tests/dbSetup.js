const mongoose = require('mongoose');
beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: `envdrift_test_${process.pid}_${Math.random().toString(36).slice(2, 8)}` });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});
afterAll(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
