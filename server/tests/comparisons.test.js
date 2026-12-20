const { newUser, newProject, upload, dbContains, request, app } = require('./helpers');
const mongoose = require('mongoose');

const DEV = `NODE_ENV=development
DATABASE_URL=mongodb://localhost:27017/dev
JWT_SECRET=dev-jwt-secret-value-000000000000000
API_URL=http://localhost:4000
DEBUG=true
PAYMENT_API_KEY=sk_test_DEVKEY_1234567890abcdef
ONLY_IN_DEV=1
`;
const PROD = `NODE_ENV=production
DATABASE_URL=mongodb+srv://prod:ProdPassw0rd!@cluster.example.net/app
JWT_SECRET=prod-jwt-secret-value-ZZZZZZZZZZZZZZZZ
API_URL=https://api.example.com
DEBUG=false
CORS_ORIGIN=https://app.example.com
`;
const RISKY_PROD = `NODE_ENV=development
DEBUG=true
CORS_ORIGIN=*
API_URL=http://api.example.com
`;

describe('comparison, reports, scanner and dashboard (full workflow)', () => {
  let alice, p, comparison, report;

  beforeAll(async () => {
    alice = await newUser('alice');
    p = await newProject(alice.agent, 'Workflow Project');
    await upload(alice.agent, p.dev.id, '.env.development', DEV);
    await upload(alice.agent, p.prod.id, '.env.production', PROD);
  });

  it('compares dev vs prod: intentional differences are not errors; real gaps are reported', async () => {
    const res = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.prod.id });
    expect(res.status).toBe(201);
    ({ comparison, report } = res.body.data);

    const f = (key, cat) => report.findings.find((x) => x.key === key && x.category === cat);
    expect(f('DATABASE_URL', 'modified').severity).toBe('info');   // environment-specific, expected
    expect(f('ONLY_IN_DEV', 'missing').severity).toBe('medium');
    expect(f('PAYMENT_API_KEY', 'missing').severity).toBe('medium');
    expect(f('CORS_ORIGIN', 'extra').severity).toBe('low');
    expect(report.findings.filter((x) => x.severity === 'critical')).toHaveLength(0);

    // score is derived from findings: 100 - 7 (ONLY_IN_DEV) - 7 (PAYMENT_API_KEY) - 3 (CORS_ORIGIN extra)
    expect(report.score.value).toBe(83);
    expect(report.score.deductions.map((d) => d.penalty).sort()).toEqual([3, 7, 7]);
    expect(report.score.status).toBe('review');
    expect(report.summary).toMatchObject({ issueCount: 3, critical: 0, medium: 2, low: 1, warnings: 3 });
    expect(report.summary.passedChecks).toBeGreaterThan(5);
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(report.score.verdict).toMatch(/review/i);
    expect(comparison).toMatchObject({ score: 83, status: 'review', issueCount: 3, projectName: 'Workflow Project' });
    expect(comparison.source.name).toBe('Development');
    expect(comparison.target.type).toBe('production');
  });

  it('stores no raw secrets anywhere and never returns them', async () => {
    for (const secret of ['ProdPassw0rd!', 'sk_test_DEVKEY_1234567890abcdef', 'prod-jwt-secret-value-ZZZZZZZZZZZZZZZZ', 'dev-jwt-secret-value-000000000000000']) {
      expect(await dbContains(secret)).toBeNull();
      expect(JSON.stringify(report)).not.toContain(secret);
    }
  });

  it('detects dangerous production configuration and missing required variables', async () => {
    await upload(alice.agent, p.staging.id, '.env.staging', RISKY_PROD);
    const res = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.staging.id });
    const r = res.body.data.report;
    // staging target => softer severities; required vars missing => critical
    expect(r.findings.some((x) => x.key === 'JWT_SECRET' && x.severity === 'critical')).toBe(true);
    expect(r.findings.some((x) => x.key === 'DEBUG' && x.category === 'risk')).toBe(true);
    expect(r.score.status).toBe('attention');
    expect(r.score.verdict).toMatch(/needs attention/i);
  });

  it('flags risky production targets with high severity', async () => {
    const q = await newProject(alice.agent, 'Risky Prod');
    await upload(alice.agent, q.dev.id, '.env', DEV);
    await upload(alice.agent, q.prod.id, '.env', RISKY_PROD + 'DATABASE_URL=mongodb://localhost/x\nJWT_SECRET=changeme\n');
    const r = (await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id })).body.data.report;
    const risk = (key) => r.findings.find((x) => x.key === key && x.category === 'risk');
    expect(risk('DEBUG').severity).toBe('high');
    expect(risk('NODE_ENV').severity).toBe('high');
    expect(risk('CORS_ORIGIN').severity).toBe('high');
    expect(risk('API_URL').severity).toBe('medium');
    expect(r.score.status).toBe('attention');
  });

  it('supports per-request rule overrides (consistent variables)', async () => {
    const q = await newProject(alice.agent, 'Rules Override');
    await upload(alice.agent, q.dev.id, '.env', 'NODE_ENV=a\nDATABASE_URL=x\nJWT_SECRET=y\nAPI_VERSION=v1');
    await upload(alice.agent, q.prod.id, '.env', 'NODE_ENV=b\nDATABASE_URL=x\nJWT_SECRET=z\nAPI_VERSION=v2');
    const base = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id });
    expect(base.body.data.report.findings.find((x) => x.key === 'API_VERSION').severity).toBe('info');
    const strict = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id, rules: { consistent: ['API_VERSION'] } });
    expect(strict.body.data.report.findings.find((x) => x.key === 'API_VERSION').severity).toBe('high');
  });

  describe('input validation and ownership', () => {
    it('rejects comparing an environment with itself, bad ids, and environments without config', async () => {
      expect((await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.dev.id })).status).toBe(400);
      expect((await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: 'x', targetEnvironmentId: p.dev.id })).status).toBe(400);
      const empty = await newProject(alice.agent, 'No Config');
      const res = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: empty.dev.id, targetEnvironmentId: empty.prod.id });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/No configuration uploaded/);
    });
    it('rejects environments from different projects', async () => {
      const other = await newProject(alice.agent, 'Other Project');
      await upload(alice.agent, other.dev.id, '.env', 'A=1');
      const res = await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: other.dev.id });
      expect(res.status).toBe(400);
    });
    it("another user cannot compare, read or export Alice's data", async () => {
      const bob = await newUser('bob');
      expect((await bob.agent.post('/api/comparisons').send({ sourceEnvironmentId: p.dev.id, targetEnvironmentId: p.prod.id })).status).toBe(404);
      expect((await bob.agent.get(`/api/comparisons/${comparison.id}`)).status).toBe(404);
      expect((await bob.agent.get(`/api/reports/${report.id}`)).status).toBe(404);
      expect((await bob.agent.get(`/api/reports/${report.id}/export?format=pdf`)).status).toBe(404);
      expect((await bob.agent.delete(`/api/comparisons/${comparison.id}`)).status).toBe(404);
      expect((await bob.agent.get('/api/comparisons')).body.data.comparisons).toHaveLength(0);
      expect((await bob.agent.get('/api/dashboard/stats')).body.data.totals).toEqual({ projects: 0, environments: 0, comparisons: 0 });
    });
  });

  describe('history and reports', () => {
    it('lists history (filterable, paginated) and opens previous reports', async () => {
      const all = await alice.agent.get('/api/comparisons');
      expect(all.body.data.comparisons.length).toBeGreaterThanOrEqual(4);
      expect(all.body.meta.total).toBeGreaterThanOrEqual(4);
      const filtered = await alice.agent.get(`/api/comparisons?projectId=${p.project.id}&limit=1`);
      expect(filtered.body.data.comparisons).toHaveLength(1);
      expect(filtered.body.data.comparisons[0].projectName).toBe('Workflow Project');
      expect((await alice.agent.get('/api/comparisons?limit=1000')).status).toBe(400);

      const one = await alice.agent.get(`/api/comparisons/${comparison.id}`);
      expect(one.body.data.report.id).toBe(report.id);
      const rep = await alice.agent.get(`/api/reports/${report.id}`);
      expect(rep.body.data.report.score.value).toBe(83);
      expect((await alice.agent.get('/api/reports')).body.data.reports.length).toBeGreaterThanOrEqual(4);
    });

    it('exports JSON and PDF', async () => {
      const json = await alice.agent.get(`/api/reports/${report.id}/export?format=json`);
      expect(json.status).toBe(200);
      expect(json.headers['content-disposition']).toMatch(/attachment; filename="envdrift-report-.*\.json"/);
      expect(json.body.report.findings.length).toBe(report.findings.length);
      expect(JSON.stringify(json.body)).not.toContain('ProdPassw0rd');

      const pdf = await alice.agent.get(`/api/reports/${report.id}/export?format=pdf`).buffer(true).parse((res, cb) => {
        const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
      expect(pdf.status).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.body.slice(0, 5).toString()).toBe('%PDF-');
      expect(pdf.body.length).toBeGreaterThan(1500);
      expect((await alice.agent.get(`/api/reports/${report.id}/export?format=xml`)).status).toBe(400);
    });
  });

  describe('source-code scanner', () => {
    const files = [
      { fileName: 'server.js', content: 'const db = process.env.DATABASE_URL;\nconst k = process.env.STRIPE_WEBHOOK_SECRET;\nconst j = process.env.JWT_SECRET;\nconst again = process.env.JWT_SECRET;' },
      { fileName: 'client.tsx', content: 'export const url: string = import.meta.env.VITE_API_URL as string;' },
    ];

    it('scans pasted sources against the environment config without persisting code', async () => {
      const res = await alice.agent.post('/api/scanner/analyze').send({ environmentId: p.prod.id, sources: files });
      expect(res.status).toBe(200);
      const { scan, report: attached } = res.body.data;
      expect(attached).toBeNull();
      expect(scan.missing.map((m) => m.name).sort()).toEqual(['STRIPE_WEBHOOK_SECRET', 'VITE_API_URL']);
      expect(scan.missing.find((m) => m.name === 'STRIPE_WEBHOOK_SECRET').locations[0]).toEqual({ file: 'server.js', line: 2 });
      expect(scan.repeated).toEqual([{ name: 'JWT_SECRET', count: 2 }]);
      expect(scan.unused).toEqual(expect.arrayContaining(['CORS_ORIGIN', 'API_URL', 'DEBUG', 'NODE_ENV']));
      expect(scan.limitations.length).toBeGreaterThan(3);
      expect(scan.stats).toMatchObject({ filesScanned: 2, filesFailed: 0, totalReferences: 5 });
      expect(await dbContains('STRIPE_WEBHOOK_SECRET')).toBeNull(); // not persisted when not attached
    });

    it('accepts multipart file uploads', async () => {
      const res = await alice.agent.post('/api/scanner/analyze').field('environmentId', p.prod.id)
        .attach('files', Buffer.from('process.env.MULTIPART_VAR;'), { filename: 'a.js' })
        .attach('files', Buffer.from('const x = <p>{process.env.OTHER}</p>;'), { filename: 'b.jsx' });
      expect(res.status).toBe(200);
      expect(res.body.data.scan.missing.map((m) => m.name).sort()).toEqual(['MULTIPART_VAR', 'OTHER']);
    });

    it('attaches findings to a report, recomputes the score, and updates history', async () => {
      const res = await alice.agent.post('/api/scanner/analyze').send({ environmentId: p.prod.id, reportId: report.id, sources: files });
      expect(res.status).toBe(200);
      const updated = res.body.data.report;
      const src = updated.findings.filter((f) => f.category === 'source' && f.severity === 'high');
      expect(src.map((f) => f.key).sort()).toEqual(['STRIPE_WEBHOOK_SECRET', 'VITE_API_URL']);
      expect(src[0].locations.length).toBeGreaterThan(0);
      expect(updated.score.value).toBe(83 - 15 - 15 - 3 * 4 + 0); // 2 high (-30) + 4 unused low (-12) => 41
      expect(updated.sourceScan.fileNames).toEqual(['server.js', 'client.tsx']);
      const hist = await alice.agent.get(`/api/comparisons/${comparison.id}`);
      expect(hist.body.data.comparison.score).toBe(updated.score.value);
      expect(hist.body.data.comparison.status).toBe('attention');

      // re-scanning replaces (not stacks) previous source findings
      const again = await alice.agent.post('/api/scanner/analyze').send({ environmentId: p.prod.id, reportId: report.id, sources: [{ fileName: 'ok.js', content: 'process.env.JWT_SECRET;' }] });
      const r2 = again.body.data.report;
      expect(r2.findings.filter((f) => f.category === 'source' && f.severity === 'high')).toHaveLength(0);
      expect(JSON.stringify(r2)).not.toContain('STRIPE_WEBHOOK_SECRET');
    });

    it('validates scanner input', async () => {
      const post = (b) => alice.agent.post('/api/scanner/analyze').send(b);
      expect((await post({ environmentId: p.prod.id })).status).toBe(400);                                    // no sources
      expect((await post({ environmentId: p.prod.id, sources: [{ fileName: 'a.py', content: 'x' }] })).status).toBe(400); // bad ext
      expect((await post({ sources: files })).status).toBe(400);                                              // no env
      const emptyEnv = await newProject(alice.agent, 'Scan Empty');
      expect((await post({ environmentId: emptyEnv.dev.id, sources: files })).status).toBe(400);              // no config
      const wrongType = await alice.agent.post('/api/scanner/analyze').field('environmentId', p.prod.id).attach('files', Buffer.from('x'), { filename: 'evil.py' });
      expect(wrongType.status).toBe(400);
      const big = await alice.agent.post('/api/scanner/analyze').field('environmentId', p.prod.id).attach('files', Buffer.from('//' + 'x'.repeat(600 * 1024)), { filename: 'big.js' });
      expect(big.status).toBe(413);
      const bob = await newUser('bobscan');
      expect((await bob.agent.post('/api/scanner/analyze').send({ environmentId: p.prod.id, sources: files })).status).toBe(404);
    });

    it('reports unparsable files without failing the whole scan', async () => {
      const res = await alice.agent.post('/api/scanner/analyze').send({ environmentId: p.prod.id, sources: [{ fileName: 'broken.js', content: 'const = = ;;; }}' }, files[0]] });
      expect(res.status).toBe(200);
      expect(res.body.data.scan.stats).toMatchObject({ filesFailed: 1, filesScanned: 1 });
    });
  });

  describe('dashboard', () => {
    it('returns real aggregates from MongoDB (nothing hardcoded)', async () => {
      const fresh = await newUser('dash');
      const empty = await fresh.agent.get('/api/dashboard/stats');
      expect(empty.body.data.totals).toEqual({ projects: 0, environments: 0, comparisons: 0 });
      expect(empty.body.data.issues.critical).toBe(0);

      const q = await newProject(fresh.agent, 'Dash');
      await upload(fresh.agent, q.dev.id, '.env', DEV);
      await upload(fresh.agent, q.prod.id, '.env', PROD);
      await upload(fresh.agent, q.staging.id, '.env', RISKY_PROD);
      await fresh.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id });
      await fresh.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id }); // same target twice
      await fresh.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.staging.id });

      const s = (await fresh.agent.get('/api/dashboard/stats')).body.data;
      expect(s.totals).toEqual({ projects: 1, environments: 3, comparisons: 3 });
      // issues come from the LATEST report per target env (prod counted once, staging once)
      expect(s.readiness).toEqual({ ready: 0, review: 1, attention: 1 });
      expect(s.issues.critical).toBeGreaterThan(0); // staging missing JWT_SECRET etc.
      expect(s.scoreTrend).toHaveLength(3);
      expect(s.recentActivity).toHaveLength(3);
      expect(s.severityDistribution.map((d) => d.severity)).toEqual(['critical', 'high', 'medium', 'low', 'info']);

      const proj = (await fresh.agent.get('/api/projects')).body.data.projects[0];
      expect(proj.lastAnalysis).toMatchObject({ status: 'attention' });
    });
  });

  it('deleting a comparison removes its report; deleting an environment removes its analyses', async () => {
    const q = await newProject(alice.agent, 'Deletes');
    await upload(alice.agent, q.dev.id, '.env', 'NODE_ENV=a\nDATABASE_URL=x\nJWT_SECRET=y');
    await upload(alice.agent, q.prod.id, '.env', 'NODE_ENV=b\nDATABASE_URL=x\nJWT_SECRET=z');
    const c1 = (await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id })).body.data;
    expect((await alice.agent.delete(`/api/comparisons/${c1.comparison.id}`)).status).toBe(200);
    expect((await alice.agent.get(`/api/reports/${c1.report.id}`)).status).toBe(404);

    const c2 = (await alice.agent.post('/api/comparisons').send({ sourceEnvironmentId: q.dev.id, targetEnvironmentId: q.prod.id })).body.data;
    await alice.agent.delete(`/api/environments/${q.dev.id}`);
    expect((await alice.agent.get(`/api/comparisons/${c2.comparison.id}`)).status).toBe(404);
    expect(await mongoose.connection.db.collection('configurationmetadatas').countDocuments({ environment: new mongoose.Types.ObjectId(q.dev.id) })).toBe(0);
  });
});
