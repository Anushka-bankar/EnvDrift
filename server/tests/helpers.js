const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');

let n = 0;
async function newUser(prefix = 'user') {
  const agent = request.agent(app); // keeps the HTTP-only cookie like a browser would
  const email = `${prefix}${Date.now()}${n++}@example.com`;
  const res = await agent.post('/api/auth/register').send({ name: 'Test User', email, password: 'Password123' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, email, user: res.body.data.user };
}
async function newProject(agent, name = `Project ${n++}`, extra = {}) {
  const res = await agent.post('/api/projects').send({ name, ...extra });
  if (res.status !== 201) throw new Error(`project failed: ${res.status} ${JSON.stringify(res.body)}`);
  const { project, environments } = res.body.data;
  const byType = Object.fromEntries(environments.map((e) => [e.type, e]));
  return { project, environments, dev: byType.development, staging: byType.staging, prod: byType.production };
}
const upload = (agent, envId, fileName, content) =>
  agent.post(`/api/environments/${envId}/configurations`).attach('file', Buffer.from(content), { filename: fileName, contentType: 'text/plain' });

// Search every collection for a raw string: proves secrets were never persisted.
async function dbContains(needle) {
  const cols = await mongoose.connection.db.listCollections().toArray();
  for (const c of cols) {
    const docs = await mongoose.connection.db.collection(c.name).find({}).toArray();
    if (JSON.stringify(docs).includes(needle)) return c.name;
  }
  return null;
}
module.exports = { app, request, newUser, newProject, upload, dbContains };
