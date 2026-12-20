// The heart of EnvDrift. Pure function: (two config snapshots + rules) -> findings.
// Values are compared via keyed fingerprints; raw values are never available here.

const RISK_RULES = [
  {
    id: 'debug-off',
    label: 'Debug mode is disabled',
    severity: { production: 'high', staging: 'low' },
    offenders: (vars) => vars.filter((v) => /^(DEBUG|APP_DEBUG|DEBUG_MODE|VITE_DEBUG)$/i.test(v.name) && v.traits.isTruthy),
    title: (v) => `Debug is enabled (${v.name})`,
    message: (v, env) => `${v.name} is switched on in ${env}. Debug mode can expose stack traces, internal state and verbose logs.`,
    recommendation: 'Disable debug flags (e.g. DEBUG=false) in production and staging.',
  },
  {
    id: 'node-env',
    label: 'NODE_ENV matches the environment',
    severity: { production: 'high', staging: 'low' },
    offenders: (vars) => vars.filter((v) => /^(NODE_ENV|APP_ENV|ENVIRONMENT)$/i.test(v.name) && v.traits.envLabel === 'development'),
    title: (v) => `${v.name} is set to a development value`,
    message: (v, env) => `${v.name} indicates a development setting while this is the ${env} environment. Frameworks change behaviour (verbose errors, no caching) based on it.`,
    recommendation: 'Set NODE_ENV=production for production deployments.',
  },
  {
    id: 'cors-wildcard',
    label: 'CORS is not a wildcard',
    severity: { production: 'high', staging: 'medium' },
    offenders: (vars) => vars.filter((v) => /(CORS|ORIGIN|ALLOWED)/i.test(v.name) && v.traits.isWildcard),
    title: (v) => `Wildcard origin in ${v.name}`,
    message: (v, env) => `${v.name} allows any origin ("*") in ${env}, which lets any website call your API from a browser.`,
    recommendation: 'Replace the wildcard CORS origin with an explicit list of trusted origins.',
  },
  {
    id: 'https-only',
    label: 'Endpoints use HTTPS',
    severity: { production: 'medium', staging: 'low' },
    offenders: (vars) => vars.filter((v) => v.traits.insecureHttp),
    title: (v) => `Insecure http:// endpoint in ${v.name}`,
    message: (v, env) => `${v.name} contains a plain http:// URL in ${env}. Traffic would be unencrypted.`,
    recommendation: 'Use https:// URLs for all non-local endpoints.',
  },
  {
    id: 'no-localhost',
    label: 'No localhost endpoints',
    severity: { production: 'high', staging: 'medium' },
    offenders: (vars) => vars.filter((v) => v.traits.hasLocalhost),
    title: (v) => `${v.name} points to localhost`,
    message: (v, env) => `${v.name} references localhost / 127.0.0.1 in ${env}. That will not resolve to the intended service when deployed.`,
    recommendation: 'Point localhost URLs at the real hosted service for this environment.',
  },
  {
    id: 'no-placeholders',
    label: 'No placeholder values',
    severity: { production: 'high', staging: 'medium' },
    offenders: (vars) => vars.filter((v) => v.traits.isPlaceholder),
    title: (v) => `${v.name} looks like a placeholder`,
    message: (v, env) => `${v.name} has a placeholder-style value (e.g. "changeme", "your_…") in ${env}.`,
    recommendation: 'Replace placeholder values with real configuration (use a secrets manager for secrets).',
  },
  {
    id: 'strong-secrets',
    label: 'Secrets are long enough',
    severity: { production: 'medium', staging: 'low' },
    offenders: (vars) => vars.filter((v) => v.sensitive && /(SECRET|SIGNING|SALT|^JWT)/i.test(v.name) && !v.empty && !v.traits.isPlaceholder && v.traits.length < 16 && v.valueType !== 'url'),
    title: (v) => `${v.name} is short`,
    message: (v, env) => `${v.name} is only ${v.traits.length} characters in ${env}. Signing secrets should be long and random (32+ characters).`,
    recommendation: 'Generate secrets of at least 32 random characters.',
  },
];

const map = (cfg) => new Map(cfg.variables.map((v) => [v.name, v]));

function compareConfigs({ source, target, rules, sourceName, targetName, targetType }) {
  const S = map(source);
  const T = map(target);
  const required = new Set(rules.required);
  const consistentRule = new Set(rules.consistent);
  const envSpecific = new Set(rules.environmentSpecific);
  const findings = [];
  const passed = [];
  const consistentKeys = [];
  const add = (f) => findings.push({ locations: [], ...f });
  const pass = (id, label) => passed.push({ id, label, origin: 'config' });

  // 1. Required variables must exist and be non-empty in the target.
  for (const key of required) {
    const v = T.get(key);
    if (!v) {
      add({ category: 'missing', severity: 'critical', key, title: `Required variable ${key} is missing`,
        message: `${key} is marked as required but is not defined in ${targetName}.`,
        recommendation: `Define ${key} in ${targetName} before deploying.` });
    } else if (v.empty) {
      add({ category: 'missing', severity: 'high', key, title: `Required variable ${key} is empty`,
        message: `${key} is defined in ${targetName} but has no value.`,
        recommendation: `Provide a value for ${key} in ${targetName}.` });
    } else pass(`required:${key}`, `Required variable ${key} is set in ${targetName}`);
  }

  // 2. Present in baseline but absent in target.
  for (const [key, v] of S) {
    if (T.has(key) || required.has(key)) continue;
    add({ category: 'missing', severity: 'medium', key, title: `${key} is missing from ${targetName}`,
      message: `${key} exists in ${sourceName} but is not defined in ${targetName}${v.sensitive ? ' (it looks like a secret)' : ''}.`,
      recommendation: `Add ${key} to ${targetName}, or remove it from ${sourceName} if it is no longer used.` });
  }
  if (![...S.keys()].some((k) => !T.has(k))) pass('parity:no-missing', `Every variable in ${sourceName} also exists in ${targetName}`);

  // 3. Present in target only.
  for (const [key] of T) {
    if (S.has(key) || required.has(key)) continue;
    add({ category: 'extra', severity: 'low', key, title: `${key} only exists in ${targetName}`,
      message: `${key} is defined in ${targetName} but not in ${sourceName}. It may be unused or newly added.`,
      recommendation: `Confirm ${key} is referenced by your code (use the Source Scanner) or remove it.` });
  }
  if (![...T.keys()].some((k) => !S.has(k) && !required.has(k))) pass('parity:no-extra', `${targetName} has no variables missing from ${sourceName}`);

  // 4. Shared variables: equal / different.
  for (const [key, sv] of S) {
    const tv = T.get(key);
    if (!tv) continue;
    const same = sv.fingerprint === tv.fingerprint;
    if (same) {
      consistentKeys.push(key);
      if (sv.sensitive && !sv.empty && !consistentRule.has(key)) {
        add({ category: 'risk', severity: 'medium', key, title: `Same secret value in both environments (${key})`,
          message: `${key} looks like a secret and has an identical value in ${sourceName} and ${targetName}. Reusing secrets across environments widens the blast radius of a leak.`,
          recommendation: `Use a distinct ${key} per environment, or add it to "consistent" rules if sharing is intentional.` });
      } else if (consistentRule.has(key)) pass(`consistent:${key}`, `${key} matches across environments as required`);
    } else if (consistentRule.has(key)) {
      add({ category: 'modified', severity: 'high', key, title: `${key} should match but differs`,
        message: `${key} is a "consistent" variable, yet its value differs between ${sourceName} and ${targetName}.`,
        recommendation: `Align ${key} between the environments, or move it to environment-specific rules.` });
    } else if (envSpecific.has(key)) {
      add({ category: 'modified', severity: 'info', key, title: `${key} differs (expected)`,
        message: `${key} differs between ${sourceName} and ${targetName}, which is expected for an environment-specific variable.` });
    } else if (sv.valueType !== tv.valueType && !sv.empty && !tv.empty) {
      add({ category: 'modified', severity: 'low', key, title: `${key} changes type (${sv.valueType} → ${tv.valueType})`,
        message: `${key} is a ${sv.valueType} in ${sourceName} but a ${tv.valueType} in ${targetName}; this often signals a typo or wrong value.`,
        recommendation: `Verify the value format of ${key} in ${targetName}.` });
    } else {
      add({ category: 'modified', severity: 'info', key, title: `${key} differs`,
        message: `${key} has different values in ${sourceName} and ${targetName}. Differences are often intentional; classify it in the project rules to silence this note.` });
    }
  }

  // 5. Duplicate declarations in the target file.
  const dups = target.duplicateKeys || [];
  for (const d of dups) {
    add({ category: 'duplicate', severity: 'low', key: d.key, title: `${d.key} is declared more than once in ${targetName}`,
      message: `${d.key} appears on lines ${d.lines.join(', ')}. The last declaration wins, which can hide mistakes.`,
      recommendation: `Remove duplicate declarations of ${d.key}.` });
  }
  if (!dups.length) pass('quality:no-duplicates', `No duplicate declarations in ${targetName}`);

  // 6. Risky settings (only meaningful for staging/production targets).
  if (targetType === 'production' || targetType === 'staging') {
    const vars = target.variables;
    for (const rule of RISK_RULES) {
      const sev = rule.severity[targetType];
      const bad = rule.offenders(vars);
      if (!bad.length) { pass(`risk:${rule.id}`, `${rule.label} in ${targetName}`); continue; }
      for (const v of bad) {
        add({ category: 'risk', severity: sev, key: v.name, title: rule.title(v),
          message: rule.message(v, targetName), recommendation: rule.recommendation });
      }
    }
  }

  return { findings, passedChecks: passed, consistentKeys };
}

module.exports = { compareConfigs, RISK_RULES };
