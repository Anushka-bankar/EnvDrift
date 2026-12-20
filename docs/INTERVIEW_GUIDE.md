# Interview guide – explaining EnvDrift

## 30-second pitch
"Apps run in dev, staging and production with different configuration. When code adds a variable, someone forgets one environment, or leaves `DEBUG=true` in production. EnvDrift compares the environment files using project rules, scans the source for the variables the code really reads, and gives a readiness score that explains every point it deducts. It never stores secret values."

## Why the problem happens
Config lives outside the code (files, dashboards, secret stores). Nothing forces it to change when code changes, so the two drift. A plain diff doesn't help because most differences are intentional.

## Walk through the data flow (React → Express → MongoDB)
1. React form posts a file (`FormData`) with Axios (`withCredentials`) → Vite proxies `/api` to Express.
2. Express middleware: Helmet → CORS → body parsing → rate limit → Origin check → router. `requireAuth` verifies the JWT from the HTTP-only cookie and loads the user.
3. `validate()` (Zod) / `objectIdParam()` validate input; Multer keeps the upload in memory.
4. `parseConfig` → entries; `describeEntries` → safe metadata; raw text is dropped.
5. Mongoose saves `ConfigurationMetadata` (new version).
6. `POST /comparisons` loads two latest versions, `compareConfigs()` (pure function) → findings, `buildAnalysis()` → score, saves `AnalysisReport` + `ComparisonHistory`.
7. React renders the report; PDF/JSON come from `/reports/:id/export`.

## How configuration comparison works
Each variable is a name + metadata + HMAC fingerprint. Sets of names give *missing* / *extra*; equal names are compared by fingerprint. Rules decide meaning: **required** (must exist), **consistent** (must match), **environment-specific** (expected to differ). Anything else that differs is informational. Risk rules read derived traits (e.g. `isWildcard`) on the target, with severity depending on whether it is production or staging.

## How the scanner works
Parse to an AST with Babel (never run the code), traverse `MemberExpression` nodes, recognise `process.env` / `import.meta.env`, then look at the parent: member access (name from the property), destructuring (names from the pattern), alias, or dynamic/whole-object use (reported as unresolved). Results are matched against the environment's variable names. Gotcha I hit and fixed: Babel throws if a visitor *returns* a value, which silently dropped later references – the unit tests caught it.

## How the score is calculated
100 − Σ(penalty by severity) with Critical 25, High 15, Medium 7, Low 3, Info 0; floor 0. Status thresholds are in the README. Every deduction is stored, so the UI can show "why".

## Security – be ready to explain
- Why store a fingerprint instead of values? To compare equality without keeping secrets; HMAC with a server key.
- Why cookie JWT instead of localStorage? HttpOnly cookies can't be read by injected JS; add SameSite + Origin check against CSRF.
- Why 404 instead of 403 for other users' data? Doesn't reveal that the resource exists.
- Why Multer memory storage? Nothing touches disk; limits on size/count/extension.
- Why identical login errors? Prevent account enumeration; a dummy bcrypt compare equalises timing.

## Testing story
Unit tests for parsers, engine, scoring, scanner; integration tests with Supertest against a real MongoDB; frontend tests with React Testing Library; a smoke script against a running server. Specific guarantee tested: after uploading files containing known secrets, no collection in MongoDB and no API response contains them.

## Trade-offs you can discuss
Fingerprints can't show *what* differs; static analysis can't see dynamic access; heuristics for "looks secret"; no session revocation; Express 5 / Mongoose 9 / Vitest chosen for current tooling (Jest's sandbox conflicted with the MongoDB driver).
