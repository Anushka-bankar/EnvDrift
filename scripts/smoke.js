#!/usr/bin/env node
// End-to-end smoke test against a RUNNING EnvDrift API (real server + real MongoDB).
//   BASE=http://localhost:5000 node scripts/smoke.js
const BASE = process.env.BASE || 'http://localhost:5000';
let cookie = '';
let failed = 0;

async function call(method, path, body, extra = {}) {
  const headers = { ...(cookie && { Cookie: cookie }), ...extra.headers };
  let payload = body;
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, res };
}
const check = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + info}`); if (!cond) failed++; };
const form = (fields, files) => { const f = new FormData(); Object.entries(fields).forEach(([k, v]) => f.append(k, v)); (files || []).forEach(([n, name, content]) => f.append(n, new Blob([content]), name)); return f; };

(async () => {
  const email = `smoke${Date.now()}@example.com`;
  let r = await call('GET', '/api/health');
  check('health', r.status === 200);

  r = await call('GET', '/api/projects');
  check('protected route rejects anonymous', r.status === 401);

  r = await call('POST', '/api/auth/register', { name: 'Smoke Test', email, password: 'Password123' });
  check('register + session cookie', r.status === 201 && cookie.startsWith('token='), JSON.stringify(r.data));

  r = await call('POST', '/api/projects', { name: 'Smoke Project', description: 'e2e' });
  const { project, environments } = r.data.data;
  const env = Object.fromEntries(environments.map((e) => [e.type, e.id]));
  check('create project with 3 environments', r.status === 201 && environments.length === 3);

  const SECRET = 'sk_live_SMOKE_SECRET_abcdef123456';
  const dev = `NODE_ENV=development\nDATABASE_URL=mongodb://localhost/dev\nJWT_SECRET=dev-secret-dev-secret-dev-secret-1234\nDEBUG=true\nPAYMENT_API_KEY=${SECRET}\n`;
  const prod = `NODE_ENV=production\nDATABASE_URL=mongodb+srv://u:p@c.example.net/prod\nJWT_SECRET=prod-secret-prod-secret-prod-secret-9\nDEBUG=true\nCORS_ORIGIN=*\n`;
  r = await call('POST', `/api/environments/${env.development}/configurations`, form({}, [['file', '.env.development', dev]]));
  check('upload dev .env (multipart)', r.status === 201 && r.data.data.configuration.keyCount === 5, JSON.stringify(r.data));
  check('response contains no secret value', !JSON.stringify(r.data).includes(SECRET));
  r = await call('POST', `/api/environments/${env.production}/configurations`, form({}, [['file', '.env.production', prod]]));
  check('upload prod .env', r.status === 201);

  r = await call('POST', `/api/environments/${env.staging}/configurations`, form({}, [['file', 'x.json', '{broken']]));
  check('invalid JSON rejected with 400', r.status === 400 && /Invalid JSON/.test(r.data.message));
  r = await call('POST', `/api/environments/${env.staging}/configurations`, form({}, [['file', 'notes.txt', 'A=1']]));
  check('bad extension rejected with 400', r.status === 400);

  r = await call('POST', '/api/comparisons', { sourceEnvironmentId: env.development, targetEnvironmentId: env.production });
  const rep = r.data.data.report;
  check('comparison created', r.status === 201);
  check('risky production config detected (DEBUG + wildcard CORS)', rep.findings.some((f) => f.key === 'DEBUG' && f.category === 'risk' && f.severity === 'high') && rep.findings.some((f) => f.key === 'CORS_ORIGIN' && f.category === 'risk'));
  check('missing variable detected (PAYMENT_API_KEY)', rep.findings.some((f) => f.key === 'PAYMENT_API_KEY' && f.category === 'missing'));
  check('score explained by deductions', rep.score.deductions.reduce((s, d) => s + d.penalty, 0) === 100 - rep.score.value, `score=${rep.score.value}`);
  console.log(`      score=${rep.score.value} status=${rep.score.status} issues=${rep.summary.issueCount}`);

  r = await call('POST', '/api/scanner/analyze', form({ environmentId: env.production, reportId: rep.id }, [['files', 'server.js', 'const a = process.env.JWT_SECRET;\nconst s = process.env.STRIPE_KEY;'], ['files', 'ui.tsx', 'export const u = import.meta.env.VITE_API_URL as string']]));
  check('scanner finds undefined variables with line numbers', r.status === 200 && r.data.data.scan.missing.some((m) => m.name === 'STRIPE_KEY' && m.locations[0].line === 2), JSON.stringify(r.data).slice(0, 300));
  check('scan attached and score recomputed', r.data.data.report && r.data.data.report.score.value < rep.score.value);

  r = await call('GET', `/api/reports/${rep.id}/export?format=pdf`);
  check('PDF export', r.status === 200 && r.data.slice(0, 5).toString() === '%PDF-');
  r = await call('GET', `/api/reports/${rep.id}/export?format=json`);
  check('JSON export has no secrets', r.status === 200 && !JSON.stringify(r.data).includes(SECRET));

  r = await call('GET', '/api/dashboard/stats');
  check('dashboard stats from DB', r.data.data.totals.projects === 1 && r.data.data.totals.comparisons === 1 && r.data.data.issues.warnings > 0);

  const other = cookie;
  cookie = '';
  await call('POST', '/api/auth/register', { name: 'Other User', email: `other${Date.now()}@example.com`, password: 'Password123' });
  r = await call('GET', `/api/projects/${project.id}`);
  check("another user cannot open this project (404)", r.status === 404);
  r = await call('GET', `/api/reports/${rep.id}`);
  check("another user cannot open this report (404)", r.status === 404);
  cookie = other;

  r = await call('POST', '/api/auth/logout');
  cookie = '';
  r = await call('GET', '/api/auth/me');
  check('logout ends the session', r.status === 401);

  console.log(failed ? `\n${failed} smoke check(s) FAILED` : '\nAll smoke checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('smoke crashed:', e); process.exit(1); });
