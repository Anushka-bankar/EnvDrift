const { compareConfigs } = require('../services/comparisonEngine');
const { describeEntries } = require('../services/configDescriber');
const { buildAnalysis } = require('../services/reportBuilder');
const { computeScore } = require('../services/scoring');
const { normalizeRules, DEFAULT_RULES } = require('../services/rules');

const cfg = (obj, duplicateKeys = []) => ({
  variables: describeEntries(Object.entries(obj).map(([key, value]) => ({ key, value }))),
  duplicateKeys,
});
const run = (src, tgt, targetType = 'production', rules = DEFAULT_RULES) =>
  compareConfigs({ source: cfg(src), target: cfg(tgt, tgt.__dups), rules: normalizeRules(rules), sourceName: 'Development', targetName: 'Production', targetType });
const find = (r, key, category) => r.findings.filter((f) => f.key === key && (!category || f.category === category));

const DEV = { NODE_ENV: 'development', DATABASE_URL: 'mongodb://localhost/dev', JWT_SECRET: 'dev-secret-dev-secret-dev-secret-12', API_URL: 'http://localhost:3000', DEBUG: 'true', LOG_LEVEL: 'debug' };
const PROD = { NODE_ENV: 'production', DATABASE_URL: 'mongodb+srv://u:p@cluster/prod', JWT_SECRET: 'prod-secret-prod-secret-prod-secret-9', API_URL: 'https://api.example.com', DEBUG: 'false', LOG_LEVEL: 'warn' };

describe('configuration comparison engine', () => {
  it('does NOT treat intentional differences as errors', () => {
    const r = run(DEV, PROD);
    expect(find(r, 'DATABASE_URL', 'modified')[0].severity).toBe('info'); // environment-specific rule
    expect(find(r, 'API_URL', 'modified')[0].severity).toBe('info');
    expect(find(r, 'LOG_LEVEL', 'modified')[0].severity).toBe('info');    // unclassified => informational, no penalty
    const a = buildAnalysis({ findings: r.findings, passedChecks: r.passedChecks });
    expect(a.score.value).toBe(100);
    expect(a.score.status).toBe('ready');
  });

  it('detects variables missing from the target and extra variables', () => {
    const r = run({ ...DEV, ONLY_DEV: '1' }, { ...PROD, ONLY_PROD: '1' });
    expect(find(r, 'ONLY_DEV', 'missing')[0].severity).toBe('medium');
    expect(find(r, 'ONLY_PROD', 'extra')[0].severity).toBe('low');
  });

  it('flags missing REQUIRED variables as critical and empty ones as high', () => {
    const { JWT_SECRET, ...noJwt } = PROD;
    const r = run(DEV, { ...noJwt, DATABASE_URL: '' });
    expect(find(r, 'JWT_SECRET', 'missing')[0].severity).toBe('critical');
    expect(find(r, 'DATABASE_URL', 'missing')[0].severity).toBe('high');
    expect(find(r, 'JWT_SECRET', 'missing')).toHaveLength(1); // not double reported
  });

  it('flags dangerous production settings', () => {
    const r = run(DEV, { NODE_ENV: 'development', DEBUG: 'true', CORS_ORIGIN: '*', API_URL: 'http://api.example.com', DATABASE_URL: 'mongodb://localhost:27017/x', JWT_SECRET: 'changeme' });
    const risks = r.findings.filter((f) => f.category === 'risk');
    const titles = risks.map((f) => f.title).join('|');
    expect(find(r, 'DEBUG', 'risk')[0].severity).toBe('high');
    expect(find(r, 'NODE_ENV', 'risk')[0].severity).toBe('high');
    expect(find(r, 'CORS_ORIGIN', 'risk')[0].severity).toBe('high');
    expect(find(r, 'API_URL', 'risk')[0].severity).toBe('medium');
    expect(find(r, 'DATABASE_URL', 'risk')[0].title).toMatch(/localhost/);
    expect(titles).toMatch(/placeholder/);
    const a = buildAnalysis({ findings: r.findings, passedChecks: r.passedChecks });
    expect(a.score.status).toBe('attention');
  });

  it('treats DEBUG=1 and DEBUG=yes as enabled too', () => {
    expect(find(run(DEV, { ...PROD, DEBUG: '1' }), 'DEBUG', 'risk')).toHaveLength(1);
    expect(find(run(DEV, { ...PROD, DEBUG: 'yes' }), 'DEBUG', 'risk')).toHaveLength(1);
    expect(find(run(DEV, { ...PROD, DEBUG: 'false' }), 'DEBUG', 'risk')).toHaveLength(0);
  });

  it('flags a short signing secret but not a long one', () => {
    expect(find(run(DEV, { ...PROD, JWT_SECRET: 'abc123' }), 'JWT_SECRET', 'risk')[0].title).toMatch(/short/);
    expect(find(run(DEV, PROD), 'JWT_SECRET', 'risk')).toHaveLength(0);
  });

  it('uses lower severities for staging and skips risk checks for development targets', () => {
    const risky = { ...PROD, DEBUG: 'true' };
    expect(find(run(DEV, risky, 'staging'), 'DEBUG', 'risk')[0].severity).toBe('low');
    expect(run(DEV, risky, 'development').findings.filter((f) => f.category === 'risk')).toHaveLength(0);
  });

  it('enforces "consistent" rules and honours them for secret reuse', () => {
    const rules = { ...DEFAULT_RULES, consistent: ['API_VERSION'] };
    const r = run({ ...DEV, API_VERSION: 'v1' }, { ...PROD, API_VERSION: 'v2' }, 'production', rules);
    expect(find(r, 'API_VERSION', 'modified')[0].severity).toBe('high');
    const same = run({ ...DEV, SHARED_TOKEN: 'abcdefghijklmnop' }, { ...PROD, SHARED_TOKEN: 'abcdefghijklmnop' });
    expect(find(same, 'SHARED_TOKEN', 'risk')[0].severity).toBe('medium');
    const intentional = run({ ...DEV, SHARED_TOKEN: 'abcdefghijklmnop' }, { ...PROD, SHARED_TOKEN: 'abcdefghijklmnop' }, 'production', { ...DEFAULT_RULES, consistent: ['SHARED_TOKEN'] });
    expect(find(intentional, 'SHARED_TOKEN', 'risk')).toHaveLength(0);
  });

  it('reports duplicate declarations found at parse time', () => {
    const r = compareConfigs({ source: cfg(DEV), target: cfg(PROD, [{ key: 'DEBUG', lines: [2, 9] }]), rules: normalizeRules(DEFAULT_RULES), sourceName: 'D', targetName: 'P', targetType: 'production' });
    expect(find(r, 'DEBUG', 'duplicate')[0].message).toMatch(/2, 9/);
  });

  it('records passed checks and consistent keys', () => {
    const r = run(DEV, { ...PROD, LOG_LEVEL: 'debug' });
    expect(r.consistentKeys).toContain('LOG_LEVEL');
    expect(r.passedChecks.some((c) => c.id === 'required:JWT_SECRET')).toBe(true);
    expect(r.passedChecks.some((c) => c.id === 'risk:cors-wildcard')).toBe(true);
  });

  it('never needs or leaks raw values', () => {
    const r = run(DEV, PROD);
    const json = JSON.stringify(r);
    for (const v of [...Object.values(DEV), ...Object.values(PROD)].filter((x) => x.length > 12)) expect(json).not.toContain(v);
  });
});

describe('transparent scoring', () => {
  const f = (severity, i) => ({ id: `F-${i}`, severity, title: `t${i}` });
  it('subtracts documented penalties and explains each deduction', () => {
    const s = computeScore([f('critical', 1), f('high', 2), f('medium', 3), f('low', 4), f('info', 5)]);
    expect(s.value).toBe(100 - 25 - 15 - 7 - 3);
    expect(s.deductions).toHaveLength(4); // info has no penalty
    expect(s.rules.find((r) => r.severity === 'critical').penalty).toBe(25);
    expect(s.status).toBe('attention');
  });
  it('never drops below zero and always flags critical issues', () => {
    expect(computeScore(Array.from({ length: 10 }, (_, i) => f('critical', i))).value).toBe(0);
    expect(computeScore([f('critical', 1)]).status).toBe('attention');
  });
  it('a clean report is ready; a lone high issue needs review', () => {
    expect(computeScore([]).status).toBe('ready');
    expect(computeScore([f('high', 1)]).status).toBe('review');
    expect(computeScore([f('info', 1), f('info', 2)]).value).toBe(100);
  });
});
