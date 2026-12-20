const { newUser, newProject, upload, request, app } = require('./helpers');
const mongoose = require('mongoose');

describe('project CRUD', () => {
  it('creates a project with the three standard environments and default rules', async () => {
    const { agent } = await newUser();
    const res = await agent.post('/api/projects').send({ name: 'Shop API', description: 'Payments', type: 'api' });
    expect(res.status).toBe(201);
    expect(res.body.data.environments.map((e) => e.type).sort()).toEqual(['development', 'production', 'staging']);
    expect(res.body.data.project.rules.required).toContain('JWT_SECRET');
  });

  it('validates project input and rejects duplicate names per user', async () => {
    const { agent } = await newUser();
    expect((await agent.post('/api/projects').send({ name: 'x' })).status).toBe(400);
    expect((await agent.post('/api/projects').send({ name: 'Same Name' })).status).toBe(201);
    expect((await agent.post('/api/projects').send({ name: 'Same Name' })).status).toBe(409);
  });

  it('lists, reads, updates (including rules) and deletes', async () => {
    const { agent } = await newUser();
    const { project } = await newProject(agent, 'Alpha');
    const list = await agent.get('/api/projects');
    expect(list.body.data.projects).toHaveLength(1);
    expect(list.body.data.projects[0].environmentCount).toBe(3);

    const upd = await agent.put(`/api/projects/${project.id}`).send({ name: 'Alpha 2', rules: { required: ['A_KEY'], consistent: ['API_VERSION'] } });
    expect(upd.status).toBe(200);
    const got = await agent.get(`/api/projects/${project.id}`);
    expect(got.body.data.project.name).toBe('Alpha 2');
    expect(got.body.data.project.rules.required).toEqual(['A_KEY']);
    expect(got.body.data.project.rules.consistent).toEqual(['API_VERSION']);
    expect(got.body.data.environments).toHaveLength(3);

    expect((await agent.put(`/api/projects/${project.id}`).send({ rules: { required: ['bad name!'] } })).status).toBe(400);

    expect((await agent.delete(`/api/projects/${project.id}`)).status).toBe(200);
    expect((await agent.get(`/api/projects/${project.id}`)).status).toBe(404);
  });

  it('returns 400 for malformed ids and 404 for unknown ones', async () => {
    const { agent } = await newUser();
    expect((await agent.get('/api/projects/not-an-id')).status).toBe(400);
    expect((await agent.get(`/api/projects/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
  });

  it("users can NOT see, edit or delete each other's projects", async () => {
    const alice = await newUser('alice');
    const bob = await newUser('bob');
    const { project, dev } = await newProject(alice.agent, 'Alice Private');

    expect((await bob.agent.get(`/api/projects/${project.id}`)).status).toBe(404);
    expect((await bob.agent.put(`/api/projects/${project.id}`).send({ name: 'Hacked' })).status).toBe(404);
    expect((await bob.agent.delete(`/api/projects/${project.id}`)).status).toBe(404);
    expect((await bob.agent.get(`/api/projects/${project.id}/environments`)).status).toBe(404);
    expect((await bob.agent.get(`/api/environments/${dev.id}`)).status).toBe(404);
    expect((await upload(bob.agent, dev.id, '.env', 'A=1')).status).toBe(404);
    expect((await bob.agent.get('/api/projects')).body.data.projects).toHaveLength(0);
    expect((await alice.agent.get(`/api/projects/${project.id}`)).body.data.project.name).toBe('Alice Private'); // untouched
  });

  it('deleting a project cascades to environments, configurations and reports', async () => {
    const { agent } = await newUser();
    const { project, dev, prod } = await newProject(agent, 'Cascade');
    await upload(agent, dev.id, '.env', 'NODE_ENV=development\nDATABASE_URL=x\nJWT_SECRET=y');
    await upload(agent, prod.id, '.env', 'NODE_ENV=production\nDATABASE_URL=x\nJWT_SECRET=y');
    const cmp = await agent.post('/api/comparisons').send({ sourceEnvironmentId: dev.id, targetEnvironmentId: prod.id });
    expect(cmp.status).toBe(201);
    await agent.delete(`/api/projects/${project.id}`);
    const db = mongoose.connection.db;
    const pid = new mongoose.Types.ObjectId(project.id);
    for (const c of ['environments', 'configurationmetadatas', 'comparisonhistories', 'analysisreports']) {
      expect(await db.collection(c).countDocuments({ project: pid })).toBe(0);
    }
  });
});

describe('environment management', () => {
  it('creates missing standard environments, rejects duplicates, renames and deletes', async () => {
    const { agent } = await newUser();
    const { project, staging } = await newProject(agent, 'Env Proj', { createDefaultEnvironments: false });
    expect((await agent.get(`/api/projects/${project.id}/environments`)).body.data.environments).toHaveLength(0);

    const one = await agent.post(`/api/projects/${project.id}/environments`).send({ type: 'staging' });
    expect(one.status).toBe(201);
    expect((await agent.post(`/api/projects/${project.id}/environments`).send({ type: 'staging' })).status).toBe(409);

    const rest = await agent.post(`/api/projects/${project.id}/environments`).send({});
    expect(rest.body.data.environments.map((e) => e.type).sort()).toEqual(['development', 'production']);
    expect((await agent.post(`/api/projects/${project.id}/environments`).send({})).status).toBe(409);
    expect((await agent.post(`/api/projects/${project.id}/environments`).send({ type: 'qa' })).status).toBe(400);

    const envId = one.body.data.environments[0].id;
    expect((await agent.put(`/api/environments/${envId}`).send({ name: 'Pre-prod' })).body.data.environment.name).toBe('Pre-prod');
    expect((await agent.put(`/api/environments/${envId}`).send({ name: '' })).status).toBe(400);
    expect((await agent.delete(`/api/environments/${envId}`)).status).toBe(200);
    expect((await agent.get(`/api/environments/${envId}`)).status).toBe(404);
  });
});
