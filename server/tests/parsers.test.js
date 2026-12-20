const { parseEnv, parseJson, parseConfig } = require('../utils/parsers');

describe('.env parser', () => {
  it('parses plain, quoted, exported and commented lines', () => {
    const r = parseEnv(`# comment\nA=1\nexport B="two words"\nC='single'  # trailing\nD=val # inline\nE=a#b\n\nBAD LINE\n1BAD=x`);
    const m = Object.fromEntries(r.entries.map((e) => [e.key, e.value]));
    expect(m).toEqual({ A: '1', B: 'two words', C: 'single', D: 'val', E: 'a#b' });
    expect(r.warnings.map((w) => w.line)).toEqual([8, 9]);
  });
  it('allows empty values', () => {
    expect(parseEnv('EMPTY=\nQ=""').entries.map((e) => e.value)).toEqual(['', '']);
  });
  it('detects duplicate declarations with line numbers; last one wins', () => {
    const r = parseEnv('A=1\nB=2\nA=3\nA=4');
    expect(r.duplicates).toEqual([{ key: 'A', lines: [1, 3, 4] }]);
    expect(r.entries.find((e) => e.key === 'A').value).toBe('4');
  });
  it('handles CRLF line endings', () => {
    expect(parseEnv('A=1\r\nB=2\r\n').entries).toHaveLength(2);
  });
});

describe('JSON parser', () => {
  it('flattens nested objects with dot notation and stringifies primitives', () => {
    const r = parseJson('{"db":{"host":"h","port":5432},"debug":true,"list":[1,2],"n":null}');
    const m = Object.fromEntries(r.entries.map((e) => [e.key, e.value]));
    expect(m).toEqual({ 'db.host': 'h', 'db.port': '5432', debug: 'true', list: '[1,2]', n: '' });
  });
  it('rejects invalid JSON without echoing file contents', () => {
    let err;
    try { parseJson('{"SECRET": "hunter2-super-secret", oops}'); } catch (e) { err = e; }
    expect(err.statusCode).toBe(400);
    expect(err.message).toMatch(/Invalid JSON/);
    expect(err.message).not.toMatch(/hunter2/);
  });
  it('rejects arrays and scalars at the top level', () => {
    expect(() => parseJson('[1,2]')).toThrow(/object/);
    expect(() => parseJson('"x"')).toThrow(/object/);
  });
});

describe('parseConfig guards', () => {
  it('rejects empty and whitespace-only content', () => {
    expect(() => parseConfig('', 'env')).toThrow(/empty/);
    expect(() => parseConfig('  \n ', 'json')).toThrow(/empty/);
  });
  it('rejects files with no variables', () => {
    expect(() => parseConfig('# only a comment', 'env')).toThrow(/No variables/);
  });
  it('rejects binary content', () => {
    expect(() => parseConfig('A=1\u0000B', 'env')).toThrow(/binary/);
  });
});
