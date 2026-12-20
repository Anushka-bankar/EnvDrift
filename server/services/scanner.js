// Static source scanner. Parses JS/TS into an AST with Babel and READS it; the code is never executed.
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const BUILTINS = { 'process.env': new Set(['NODE_ENV']), 'import.meta.env': new Set(['MODE', 'DEV', 'PROD', 'BASE_URL', 'SSR']) };
const WRAPPERS = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSTypeAssertion', 'TSSatisfiesExpression', 'ParenthesizedExpression']);

const LIMITATIONS = [
  'Static analysis only: code is parsed, never executed.',
  'Dynamic access such as process.env[name] cannot be resolved and is reported as unresolved.',
  'Aliases (const env = process.env; env.X) are detected but accesses through the alias are not tracked.',
  'Only the files you provide are scanned, so "unused in source" means "unused in the scanned files".',
  'Assignments to process.env.X are treated as writes and are not counted as references.',
  'Non-JS/TS files, build-time define/replace plugins and config loaders (e.g. dotenv-expand, config packages) are not analysed.',
];

function parseSource(fileName, content) {
  const ext = path.extname(fileName).toLowerCase();
  const plugins = ext === '.tsx' ? ['typescript', 'jsx'] : ['.ts', '.mts', '.cts'].includes(ext) ? ['typescript', 'decorators-legacy'] : ['jsx'];
  return parser.parse(content, {
    sourceType: 'unambiguous', plugins, errorRecovery: true,
    allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true,
  });
}

function envKind(node) {
  if (!node || (node.type !== 'MemberExpression' && node.type !== 'OptionalMemberExpression')) return null;
  const { object, property, computed } = node;
  const isEnv = (!computed && property.type === 'Identifier' && property.name === 'env')
    || (computed && property.type === 'StringLiteral' && property.value === 'env');
  if (!isEnv) return null;
  if (object.type === 'Identifier' && object.name === 'process') return 'process.env';
  if (object.type === 'MetaProperty' && object.meta.name === 'import' && object.property.name === 'meta') return 'import.meta.env';
  return null;
}

function staticKey(prop, computed) {
  if (!computed && prop.type === 'Identifier') return prop.name;
  if (prop.type === 'StringLiteral') return prop.value;
  if (prop.type === 'TemplateLiteral' && prop.expressions.length === 0) return prop.quasis[0].value.cooked;
  return null;
}

function climb(p) {
  let child = p;
  while (child.parentPath && WRAPPERS.has(child.parentPath.node.type)) child = child.parentPath;
  return child; // outermost wrapper (or p itself)
}

function scanFile(fileName, content, out) {
  const ast = parseSource(fileName, content);
  const ref = (variable, kind, access, loc) => out.references.push({ variable, kind, access, file: fileName, line: loc.start.line, column: loc.start.column + 1 });
  const unresolved = (reason, loc) => out.unresolved.push({ file: fileName, line: loc.start.line, reason });

  // NOTE: Babel throws if a visitor *returns* a value, so the logic lives in a helper and the visitor returns nothing.
  const visit = (p) => {
    {
      const kind = envKind(p.node);
      if (!kind) return;
      const top = climb(p);
      const parent = top.parent;
      const loc = p.node.loc;

      if ((parent.type === 'MemberExpression' || parent.type === 'OptionalMemberExpression') && parent.object === top.node) {
        const gp = top.parentPath.parent;
        if (gp && gp.type === 'AssignmentExpression' && gp.left === parent) return; // write, not a read
        const name = staticKey(parent.property, parent.computed);
        if (name === null) return unresolved(`Dynamic key on ${kind} (computed expression); variable name cannot be determined`, parent.loc);
        return ref(name, kind, parent.computed ? 'bracket' : 'dot', parent.loc);
      }

      let pattern = null;
      if (parent.type === 'VariableDeclarator' && parent.init === top.node) pattern = parent.id;
      else if (parent.type === 'AssignmentExpression' && parent.right === top.node && parent.left.type === 'ObjectPattern') pattern = parent.left;

      if (pattern && pattern.type === 'ObjectPattern') {
        for (const prop of pattern.properties) {
          if (prop.type === 'RestElement') { unresolved(`Rest element collects every variable from ${kind}`, prop.loc); continue; }
          const name = staticKey(prop.key, prop.computed);
          if (name === null) unresolved(`Computed destructuring key on ${kind}`, prop.loc);
          else ref(name, kind, 'destructure', prop.loc);
        }
        return;
      }
      if (pattern && pattern.type === 'Identifier') return unresolved(`${kind} aliased to "${pattern.name}"; accesses through the alias are not tracked`, loc);
      unresolved(`${kind} is used as a whole object (spread, argument, return, ...)`, loc);
    }
  };
  traverse(ast, { 'MemberExpression|OptionalMemberExpression'(p) { visit(p); } });
  return ast.errors ? ast.errors.length : 0;
}

function scanSources(sources, configNames) {
  const out = { references: [], unresolved: [], failedFiles: [] };
  let recovered = 0;
  for (const s of sources) {
    try { recovered += scanFile(s.fileName, s.content, out); }
    catch (err) {
      // never echo code; report only that parsing failed and where
      const where = err.loc ? ` at line ${err.loc.line}` : '';
      out.failedFiles.push({ file: s.fileName, error: `Could not parse file${where}` });
    }
  }

  const byVar = new Map();
  for (const r of out.references) {
    if (!byVar.has(r.variable)) byVar.set(r.variable, { name: r.variable, kind: r.kind, count: 0, locations: [], builtin: BUILTINS[r.kind].has(r.variable) });
    const e = byVar.get(r.variable);
    e.count += 1;
    if (e.locations.length < 50) e.locations.push({ file: r.file, line: r.line });
  }
  const variables = [...byVar.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const cfg = new Set(configNames);
  const missing = variables.filter((v) => !v.builtin && !cfg.has(v.name));
  const referenced = new Set(variables.map((v) => v.name));
  const unused = [...cfg].filter((n) => !referenced.has(n)).sort();
  const cannotConfirmUnused = out.unresolved.length > 0 || out.failedFiles.length > 0;

  return {
    variables, missing, unused,
    repeated: variables.filter((v) => v.count > 1).map((v) => ({ name: v.name, count: v.count })),
    unresolved: out.unresolved,
    failedFiles: out.failedFiles,
    cannotConfirmUnused,
    stats: {
      filesScanned: sources.length - out.failedFiles.length,
      filesFailed: out.failedFiles.length,
      totalReferences: out.references.length,
      distinctVariables: variables.length,
      recoveredSyntaxErrors: recovered,
    },
    limitations: LIMITATIONS,
  };
}

// Convert a scan into report findings + passed checks. `alreadyMissing` avoids double-penalising keys the config audit flagged.
function scanToFindings(scan, alreadyMissing = new Set()) {
  const findings = [];
  const passedChecks = [];
  for (const v of scan.missing) {
    if (alreadyMissing.has(v.name)) continue;
    findings.push({
      category: 'source', severity: 'high', key: v.name,
      title: `${v.name} is used in code but not defined in configuration`,
      message: `${v.name} is referenced ${v.count} time(s) in the scanned source but is not declared in the selected environment's configuration.`,
      recommendation: `Define ${v.name} in the environment configuration (or remove the reference).`,
      locations: v.locations.slice(0, 10),
    });
  }
  for (const name of scan.unused) {
    findings.push({
      category: 'source', severity: scan.cannotConfirmUnused ? 'info' : 'low', key: name,
      title: `${name} is configured but not referenced in scanned code`,
      message: `${name} is defined in configuration but no reference was found in the scanned files${scan.cannotConfirmUnused ? ' (dynamic access or unparsable files mean this cannot be confirmed)' : ''}.`,
      recommendation: `Remove ${name} if it is unused, or scan the files that use it.`,
    });
  }
  for (const u of scan.unresolved.slice(0, 50)) {
    findings.push({ category: 'source', severity: 'info', key: '', title: 'Environment access that could not be resolved', message: u.reason, locations: [{ file: u.file, line: u.line }] });
  }
  for (const f of scan.failedFiles) {
    findings.push({ category: 'source', severity: 'info', key: '', title: `Could not parse ${f.file}`, message: f.error, locations: [{ file: f.file, line: 0 }] });
  }
  if (!scan.missing.filter((v) => !alreadyMissing.has(v.name)).length) {
    passedChecks.push({ id: 'source:all-defined', label: `All ${scan.variables.filter((v) => !v.builtin).length} referenced variables are defined in configuration`, origin: 'source' });
  }
  if (!scan.unused.length) passedChecks.push({ id: 'source:no-unused', label: 'Every configured variable is referenced in scanned code', origin: 'source' });
  return { findings, passedChecks };
}

module.exports = { scanSources, scanToFindings, LIMITATIONS };
