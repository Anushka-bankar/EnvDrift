// Proves the demo data in /samples behaves as documented in samples/README.md.
const fs = require('fs');
const path = require('path');
const { newUser, newProject, upload } = require('./helpers');

const S = path.join(__dirname, '..', '..', 'samples');
const read = (...p) => fs.readFileSync(path.join(S, ...p), 'utf8');

describe('demo sample files', () => {
  it('produce the documented results', async () => {
    const { agent } = await newUser('demo');
    const p = await newProject(agent, 'Sample Shop');
    for (const [env, file] of [[p.dev, '.env.development'], [p.staging, '.env.staging'], [p.prod, '.env.production']]) {
      expect((await upload(agent, env.id, file, read(file))).status).toBe(201);
    }

    const prod = (await agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.prod.id })).body.data.report;
    expect(prod.score.status).toBe('attention');
    const keys = (cat, sev) => prod.findings.filter((f) => f.category === cat && f.severity === sev).map((f) => f.key);
    expect(keys('missing', 'critical')).toEqual(['JWT_SECRET']);
    expect(keys('risk', 'high').sort()).toEqual(['CORS_ORIGIN', 'DEBUG', 'NODE_ENV', 'PAYMENT_API_KEY']);
    expect(keys('risk', 'medium')).toContain('API_URL');

    const stg = (await agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.staging.id })).body.data.report;
    expect(stg.score.value).toBe(100);
    expect(stg.score.status).toBe('ready');
    expect(stg.findings.every((f) => f.severity === 'info')).toBe(true); // differences exist but are expected

    const scan = await agent.post('/api/scanner/analyze')
      .field('environmentId', p.staging.id).field('reportId', stg.id)
      .attach('files', fs.readFileSync(path.join(S, 'src', 'server.js')), { filename: 'server.js' })
      .attach('files', fs.readFileSync(path.join(S, 'src', 'client.tsx')), { filename: 'client.tsx' });
    expect(scan.status).toBe(200);
    expect(scan.body.data.scan.missing.map((m) => m.name).sort()).toEqual(['REDIS_URL', 'STRIPE_WEBHOOK_SECRET', 'VITE_API_URL']);
    expect(scan.body.data.scan.unresolved.some((u) => /Dynamic key/.test(u.reason))).toBe(true);
    expect(scan.body.data.report.score.value).toBeLessThan(100);
  });
});
