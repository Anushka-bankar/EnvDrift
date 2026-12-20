// Pure parsers: text in -> structured entries out. Nothing is ever executed or eval'd.
const AppError = require('./AppError');

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const MAX_KEYS = 1000;

function unquote(raw) {
  const v = raw.trim();
  if (v.startsWith('"') || v.startsWith("'")) {
    const q = v[0];
    let out = '';
    for (let i = 1; i < v.length; i++) {
      const c = v[i];
      if (q === '"' && c === '\\' && i + 1 < v.length) {
        const n = v[++i];
        out += n === 'n' ? '\n' : n;
      } else if (c === q) {
        return out; // anything after the closing quote (e.g. a comment) is ignored
      } else out += c;
    }
    return v.slice(1); // unterminated quote: keep the rest as-is
  }
  const hash = v.search(/\s#/); // inline comment needs whitespace before '#'
  return (hash === -1 ? v : v.slice(0, hash)).trim();
}

function parseEnv(content) {
  const map = new Map();
  const dupLines = new Map();
  const warnings = [];
  content.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    let s = raw.trim();
    if (!s || s.startsWith('#')) return;
    if (s.startsWith('export ')) s = s.slice(7).trim();
    const eq = s.indexOf('=');
    if (eq === -1) return warnings.push({ line, message: 'Not in KEY=VALUE format; line skipped' });
    const key = s.slice(0, eq).trim();
    if (!KEY_RE.test(key)) return warnings.push({ line, message: 'Invalid variable name; line skipped' });
    const value = unquote(s.slice(eq + 1));
    if (map.has(key)) {
      if (!dupLines.has(key)) dupLines.set(key, [map.get(key).line]);
      dupLines.get(key).push(line);
    }
    map.set(key, { key, value, line }); // last declaration wins, like dotenv
  });
  return finish([...map.values()], dupLines, warnings);
}

function jsonErrorLocation(content, err) {
  const m = /position (\d+)/.exec(err.message);
  if (!m) return '';
  const before = content.slice(0, Number(m[1]));
  const line = before.split('\n').length;
  const col = before.length - before.lastIndexOf('\n');
  return ` near line ${line}, column ${col}`;
}

function flatten(obj, prefix, out, depth) {
  for (const [k, v] of Object.entries(obj)) {
    const name = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 8) flatten(v, name, out, depth + 1);
    else {
      const value = v === null ? '' : Array.isArray(v) || typeof v === 'object' ? JSON.stringify(v) : String(v);
      out.push({ key: name, value, line: null });
    }
  }
}

function parseJson(content) {
  let data;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch (err) {
    // Deliberately do NOT echo err.message: V8 includes a snippet of the file in it.
    throw new AppError(`Invalid JSON${jsonErrorLocation(content, err)}`, 400);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('JSON configuration must be an object of key/value pairs', 400);
  }
  const entries = [];
  flatten(data, '', entries, 0);
  return finish(entries, new Map(), []);
}

function finish(entries, dupLines, warnings) {
  if (entries.length === 0) throw new AppError('No variables found in the file', 400);
  if (entries.length > MAX_KEYS) throw new AppError(`Too many variables (max ${MAX_KEYS})`, 400);
  return {
    entries,
    duplicates: [...dupLines].map(([key, lines]) => ({ key, lines })),
    warnings,
  };
}

function parseConfig(content, format) {
  if (typeof content !== 'string' || content.trim() === '') throw new AppError('File is empty', 400);
  if (content.includes('\u0000')) throw new AppError('File appears to be binary, not text', 400);
  return format === 'json' ? parseJson(content) : parseEnv(content);
}

module.exports = { parseEnv, parseJson, parseConfig, MAX_KEYS };
