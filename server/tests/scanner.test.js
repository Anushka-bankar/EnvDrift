const { scanSources, scanToFindings } = require('../services/scanner');

const scan = (code, fileName = 'a.js', config = []) => scanSources([{ fileName, content: code }], config);
const names = (s) => s.variables.map((v) => v.name).sort();

describe('source scanner (static analysis)', () => {
  it('finds process.env dot and bracket access with file and line numbers', () => {
    const s = scan(`const a = process.env.DATABASE_URL;\n\nconst b = process.env['JWT_SECRET'];\nconst c = process.env["PAYMENT_API_KEY"];`);
    expect(names(s)).toEqual(['DATABASE_URL', 'JWT_SECRET', 'PAYMENT_API_KEY']);
    const jwt = s.variables.find((v) => v.name === 'JWT_SECRET');
    expect(jwt.locations[0]).toEqual({ file: 'a.js', line: 3 });
  });

  it('finds import.meta.env references (Vite)', () => {
    const s = scan('const url = import.meta.env.VITE_API_URL;', 'client.jsx');
    expect(names(s)).toEqual(['VITE_API_URL']);
    expect(s.variables[0].kind).toBe('import.meta.env');
  });

  it('handles destructuring and reports rest elements as unresolved', () => {
    const s = scan('const { A, B: renamed, ...rest } = process.env;');
    expect(names(s)).toEqual(['A', 'B']);
    expect(s.unresolved[0].reason).toMatch(/Rest element/);
  });

  it('reports dynamic access and aliases as unresolved instead of guessing', () => {
    const s = scan('const k = "X"; const a = process.env[k]; const env = process.env; foo(process.env);');
    expect(s.variables).toHaveLength(0);
    const reasons = s.unresolved.map((u) => u.reason).join('|');
    expect(reasons).toMatch(/Dynamic key/);
    expect(reasons).toMatch(/aliased to "env"/);
    expect(reasons).toMatch(/whole object/);
  });

  it('counts repeated references', () => {
    const s = scan('process.env.A; process.env.A; process.env.B;');
    expect(s.repeated).toEqual([{ name: 'A', count: 2 }]);
  });

  it('ignores writes and does not execute code', () => {
    global.__SCANNER_EXECUTED__ = false;
    const s = scan('process.env.WRITTEN = "x"; global.__SCANNER_EXECUTED__ = true; process.env.READ;');
    expect(names(s)).toEqual(['READ']);
    expect(global.__SCANNER_EXECUTED__).toBe(false);
  });

  it('parses TypeScript and TSX (type assertions, non-null)', () => {
    const ts = scan('const x = (process.env as any).FROM_TS; const y: string = process.env.NON_NULL!; interface I { a: string }', 'x.ts');
    expect(names(ts)).toEqual(['FROM_TS', 'NON_NULL']);
    const tsx = scan('export const C = () => <div title={import.meta.env.VITE_TITLE as string} />;', 'c.tsx');
    expect(names(tsx)).toEqual(['VITE_TITLE']);
  });

  it('finds optional chaining usage and JSX files', () => {
    expect(names(scan('const v = process?.env?.OPT;'))).toEqual(['OPT']);
    expect(names(scan('const C = () => <p>{process.env.IN_JSX}</p>;', 'c.jsx'))).toEqual(['IN_JSX']);
  });

  it('compares references against configuration', () => {
    const s = scan('process.env.DEFINED; process.env.MISSING; process.env.NODE_ENV;', 'a.js', ['DEFINED', 'UNUSED_ONE', 'NODE_ENV']);
    expect(s.missing.map((m) => m.name)).toEqual(['MISSING']);
    expect(s.unused).toEqual(['UNUSED_ONE']);
  });

  it('does not flag built-ins like NODE_ENV or import.meta.env.MODE as missing', () => {
    const s = scan('process.env.NODE_ENV; import.meta.env.MODE; import.meta.env.DEV;', 'a.js', []);
    expect(s.missing).toHaveLength(0);
  });

  it('survives unparsable files and reports them without echoing code', () => {
    const r = scanSources([{ fileName: 'bad.js', content: 'const secret = "hunter2" +++ ;; }}}{{' }, { fileName: 'ok.js', content: 'process.env.OK;' }], []);
    expect(names(r)).toEqual(['OK']);
    expect(JSON.stringify(r)).not.toContain('hunter2');
  });

  it('turns a scan into findings with locations, and avoids double penalties', () => {
    const s = scan('process.env.NEWVAR;\nprocess.env.ALREADY;', 'svc.js', ['UNUSED']);
    const { findings, passedChecks } = scanToFindings(s, new Set(['ALREADY']));
    const miss = findings.filter((f) => f.severity === 'high');
    expect(miss).toHaveLength(1);
    expect(miss[0].key).toBe('NEWVAR');
    expect(miss[0].locations[0]).toEqual({ file: 'svc.js', line: 1 });
    expect(findings.some((f) => f.key === 'UNUSED' && f.severity === 'low')).toBe(true);
    expect(passedChecks).toHaveLength(0);
  });

  it('downgrades "unused" to informational when dynamic access prevents certainty', () => {
    const s = scan('const x = process.env[name];', 'a.js', ['MAYBE_USED']);
    expect(scanToFindings(s).findings.find((f) => f.key === 'MAYBE_USED').severity).toBe('info');
  });
});
