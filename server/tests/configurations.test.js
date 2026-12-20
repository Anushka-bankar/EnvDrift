const { newUser, newProject, upload, dbContains, request, app } = require('./helpers');

const SECRET = 'sk_live_SUPER_SECRET_VALUE_9f8e7d6c5b4a';
const DB_URL = 'mongodb+srv://admin:p4ssw0rdLeak@cluster0.example.mongodb.net/prod';

describe('configuration upload', () => {
  let agent, dev;
  beforeAll(async () => {
    ({ agent } = await newUser());
    ({ dev } = await newProject(agent, 'Upload Proj'));
  });

  it('parses a .env file, versions uploads, and returns metadata only', async () => {
    const content = `NODE_ENV=development\nPAYMENT_API_KEY=${SECRET}\nDATABASE_URL=${DB_URL}\nDEBUG=true\nPORT=3000`;
    const res = await upload(agent, dev.id, '.env', content);
    expect(res.status).toBe(201);
    const cfg = res.body.data.configuration;
    expect(cfg).toMatchObject({ version: 1, format: 'env', keyCount: 5, fileName: '.env' });
    const key = cfg.variables.find((v) => v.name === 'PAYMENT_API_KEY');
    expect(key).toMatchObject({ sensitive: true, valueType: 'string', empty: false });
    expect(cfg.variables.find((v) => v.name === 'DATABASE_URL')).toMatchObject({ sensitive: true, valueType: 'url' });
    expect(cfg.variables.find((v) => v.name === 'PORT').sensitive).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
    expect(JSON.stringify(res.body)).not.toContain('p4ssw0rdLeak');
    expect(JSON.stringify(res.body)).not.toMatch(/fingerprint/);

    const second = await upload(agent, dev.id, '.env.development', 'NODE_ENV=development\nPAYMENT_API_KEY=other');
    expect(second.body.data.configuration.version).toBe(2);
  });

  it('NEVER persists or returns raw secret values (checked across every collection)', async () => {
    expect(await dbContains(SECRET)).toBeNull();
    expect(await dbContains('p4ssw0rdLeak')).toBeNull();
    const list = await agent.get(`/api/environments/${dev.id}/configurations`);
    expect(JSON.stringify(list.body)).not.toContain(SECRET);
    expect(list.body.data.configurations.length).toBeGreaterThanOrEqual(2);
    expect(list.body.data.configurations[0].variables).toBeUndefined(); // history list is summary only
    expect(JSON.stringify(list.body)).not.toMatch(/fingerprint/);
  });

  it('accepts JSON files (flattened) and pasted content', async () => {
    const res = await upload(agent, dev.id, 'config.json', JSON.stringify({ db: { host: 'h', password: 'pw-secret-json-xyz' }, DEBUG: false }));
    expect(res.status).toBe(201);
    expect(res.body.data.configuration.variables.map((v) => v.name).sort()).toEqual(['DEBUG', 'db.host', 'db.password']);
    expect(await dbContains('pw-secret-json-xyz')).toBeNull();

    const pasted = await agent.post(`/api/environments/${dev.id}/configurations`).send({ fileName: '.env.example', content: 'A=1\nB=2' });
    expect(pasted.status).toBe(201);
    expect(pasted.body.data.configuration.keyCount).toBe(2);
  });

  it('records duplicate declarations and skipped lines as warnings', async () => {
    const res = await upload(agent, dev.id, '.env', 'A=1\nA=2\nthis is junk');
    expect(res.status).toBe(201);
    expect(res.body.data.configuration.duplicateKeys).toEqual([{ key: 'A', lines: [1, 2] }]);
    expect(res.body.data.configuration.warnings[0].line).toBe(3);
  });

  describe('edge cases', () => {
    it('empty file -> 400', async () => {
      expect((await upload(agent, dev.id, '.env', '')).status).toBe(400);
      expect((await upload(agent, dev.id, '.env', '   \n\n')).status).toBe(400);
    });
    it('invalid JSON -> 400 without echoing contents', async () => {
      const res = await upload(agent, dev.id, 'c.json', '{"SECRET":"leakme-123", oops');
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Invalid JSON/);
      expect(JSON.stringify(res.body)).not.toContain('leakme-123');
    });
    it('invalid extension -> 400', async () => {
      const res = await upload(agent, dev.id, 'notes.txt', 'A=1');
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Unsupported file type/);
      expect((await upload(agent, dev.id, 'run.exe', 'A=1')).status).toBe(400);
    });
    it('oversized file -> 413', async () => {
      const big = 'A=' + 'x'.repeat(300 * 1024);
      expect((await upload(agent, dev.id, '.env', big)).status).toBe(413);
    });
    it('binary content -> 400', async () => {
      const res = await agent.post(`/api/environments/${dev.id}/configurations`).attach('file', Buffer.from([0x41, 0x3d, 0x00, 0x01, 0x02]), { filename: '.env' });
      expect(res.status).toBe(400);
    });
    it('no file at all -> 400', async () => {
      expect((await agent.post(`/api/environments/${dev.id}/configurations`).send({})).status).toBe(400);
    });
    it('too many variables -> 400', async () => {
      const many = Array.from({ length: 1001 }, (_, i) => `K${i}=1`).join('\n');
      expect((await upload(agent, dev.id, '.env', many)).status).toBe(400);
    });
    it('uploads require authentication', async () => {
      const res = await request(app).post(`/api/environments/${dev.id}/configurations`).attach('file', Buffer.from('A=1'), '.env');
      expect(res.status).toBe(401);
    });
    it('uploaded files are never executed', async () => {
      global.__PWNED__ = false;
      await upload(agent, dev.id, 'x.json', '{"a":"b"}');
      await upload(agent, dev.id, '.env', 'A=$(touch /tmp/envdrift_pwned)\nB=`touch /tmp/envdrift_pwned`');
      expect(require('fs').existsSync('/tmp/envdrift_pwned')).toBe(false);
    });
  });
});
