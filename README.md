# EnvDrift – Smart Deployment Readiness Auditor

> Find environment-configuration problems **before** you deploy.

EnvDrift is a MERN application that compares the configuration of Development, Staging and Production, scans JavaScript/TypeScript source for the environment variables the code really uses, and produces a transparent deployment-readiness report. Built as a technical assessment for a Software Developer Intern role at Frigga Cloud Labs.

## Contents
1. [Problem statement](#problem-statement) · 2. [Solution](#proposed-solution) · 3. [Features](#features) · 4. [Tech stack](#technology-stack) · 5. [Architecture](#architecture) · 6. [Screenshots](#screenshots) · 7. [Database design](#database-design) · 8. [API documentation](#api-documentation) · 9. [Installation](#installation-and-setup) · 10. [Testing](#testing) · 11. [Security](#security-considerations) · 12. [Limitations](#known-limitations) · 13. [Future work](#future-improvements) · 14. [AI-assisted development](#ai-assisted-development-using-codezero)

## Problem statement
Applications run in several environments, each with its own configuration (`DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, `CORS_ORIGIN`, …). When code adds or changes a variable, the matching settings are often forgotten in one environment. The result: missing or empty variables, `DEBUG=true` or `NODE_ENV=development` in production, wildcard CORS, `http://` endpoints, unused leftovers, and failed or insecure deployments. Comparing files by hand is slow and error-prone, and a plain text diff is misleading because **many differences between environments are intentional**.

## Proposed solution
EnvDrift centralises configuration audits:
- Upload `.env`, `.env.example` or JSON files per environment (versioned).
- A **rule-aware comparison engine** separates real problems from expected differences.
- A **static source scanner** finds `process.env.X` / `import.meta.env.X` references (file + line) and matches them to configuration.
- A **transparent readiness score** (100 minus documented penalties) explains itself finding by finding.
- History, JSON/PDF reports and a dashboard track progress over time.

It is a configuration *audit*, not a guarantee that a deployment will succeed.

## Features
| Module | What it does |
|---|---|
| Authentication | Register / login / logout, bcrypt hashing, JWT in an HTTP-only cookie, protected routes, per-user data isolation |
| Dashboard | Totals, critical/warning counts, readiness donut, severity bars, score trend, recent activity – all aggregated from MongoDB |
| Projects | Create, list, edit, delete (cascading), project dashboard with rules editor |
| Environments | Development / Staging / Production, versioned uploads (file or paste), parse warnings, duplicate detection |
| Comparison engine | Missing, extra, modified, consistent variables + risky settings; configurable *required / same-everywhere / environment-specific* rules |
| Source scanner | Babel AST analysis of JS/JSX/TS/TSX; destructuring, bracket access, `import.meta.env`, repeated and unresolvable references |
| Readiness analysis | Critical/High/Medium/Low/Info findings, score with per-deduction explanation, passed checks, recommendations |
| History & reports | Every analysis saved (metadata only); open past reports; export **JSON** or **PDF** |

## Technology stack
**Frontend:** React 19, Vite, Tailwind CSS 4, React Router, Axios, Lucide, Recharts · **Backend:** Node.js, Express 5, Mongoose, MongoDB Atlas, JWT, bcryptjs, Zod, Multer (memory storage), Helmet, express-rate-limit, @babel/parser + @babel/traverse, PDFKit · **Testing:** Vitest, Supertest, mongodb-memory-server, React Testing Library.
Monaco Editor (listed as optional in the brief) was intentionally not added: paste-or-upload covers the need without a large dependency.

## Architecture
```mermaid
flowchart LR
  subgraph Browser
    UI[React + Vite SPA]
  end
  subgraph Server[Express API]
    MW[helmet · CORS · origin check · rate limit · auth] --> R[Routes] --> C[Controllers]
    C --> P[Parsers .env / JSON]
    C --> D[Config describer<br/>safe metadata + HMAC fingerprints]
    C --> E[Comparison engine]
    C --> S[Source scanner - Babel AST]
    E --> B[Report builder + scoring]
    S --> B
    C --> PDF[PDF export]
  end
  DB[(MongoDB Atlas)]
  UI -- "JSON over HTTPS + HTTP-only cookie" --> MW
  C <--> DB
```
**Data flow for a comparison:** upload → Multer keeps the file in RAM → parser → `describeEntries` turns each value into *safe metadata* (type, "looks secret", length, a keyed fingerprint, derived flags such as `isWildcard`) → raw text is discarded → only metadata is saved. `POST /api/comparisons` loads the latest metadata of two environments, runs the pure `compareConfigs()` function with the project's rules, `buildAnalysis()` computes the score, and the report and history entry are stored.

```
envdrift/
├── client/            React app (pages, components, context, hooks, services, tests)
├── server/
│   ├── config/        env validation, DB connection
│   ├── controllers/   thin HTTP handlers
│   ├── middleware/    auth, validation, errors, origin check
│   ├── models/        User, Project, Environment, ConfigurationMetadata, ComparisonHistory, AnalysisReport
│   ├── routes/        API routing
│   ├── services/      comparisonEngine, scanner, scoring, reportBuilder, configDescriber, pdfReport, rules
│   ├── utils/         parsers, fingerprint, file helpers
│   └── tests/         unit + integration tests (real MongoDB)
├── samples/           fake demo files (see samples/README.md)
├── scripts/smoke.js   end-to-end check against a running API
└── docs/              screenshots folder, interview guide
```

## Screenshots
Add your screenshots to `docs/screenshots/` after running the app, then reference them here:

| | |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Comparison report](docs/screenshots/compare-report.png) |
| ![Environments](docs/screenshots/environments.png) | ![Source scanner](docs/screenshots/scanner.png) |

## Database design
```mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  PROJECT ||--o{ ENVIRONMENT : has
  ENVIRONMENT ||--o{ CONFIGURATION_METADATA : "versions"
  PROJECT ||--o{ COMPARISON_HISTORY : records
  COMPARISON_HISTORY ||--|| ANALYSIS_REPORT : "details"
  ENVIRONMENT ||--o{ COMPARISON_HISTORY : "source/target"
```
| Collection | Key fields | Indexes |
|---|---|---|
| `users` | name, email, passwordHash (never returned) | unique `email` |
| `projects` | user, name, description, type, `rules{required, consistent, environmentSpecific}` | unique `(user, name)` |
| `environments` | user, project, name, type(development/staging/production) | unique `(project, type)` |
| `configurationmetadatas` | environment, version, fileName, format, keyCount, duplicateKeys, warnings, `variables[{name, valueType, sensitive, empty, fingerprint, traits}]` | unique `(environment, version desc)` |
| `comparisonhistories` | project, source/target {environment, name, type, configVersion}, issueCount, score, status, report | `(user, createdAt desc)` |
| `analysisreports` | findings[], passedChecks[], summary, score{value, status, deductions[]}, recommendations[], sourceScan{fileNames, stats, limitations}, rules snapshot | `user`, `project` |

**There is deliberately no field that can hold a raw configuration value or source code.**

## API documentation
All responses use `{ "success": true, "data": … }` or `{ "success": false, "message": "…", "details": […] }`. All routes except register/login/logout/health require the auth cookie. Resources owned by other users return `404`.

| Method & path | Purpose |
|---|---|
| `POST /api/auth/register` · `login` · `logout` | Account + session cookie |
| `GET /api/auth/me` · `PUT /api/auth/profile` · `PUT /api/auth/password` | Current user, settings |
| `POST/GET /api/projects` · `GET/PUT/DELETE /api/projects/:id` | Project CRUD (delete cascades) |
| `POST/GET /api/projects/:id/environments` | Create (one type, or all missing) / list |
| `GET/PUT/DELETE /api/environments/:id` | Read, rename, delete environment |
| `POST /api/environments/:id/configurations` | Upload `.env`/`.json` (multipart `file`, or JSON `{fileName, content}`) |
| `GET /api/environments/:id/configurations` | Version history + latest variable metadata |
| `POST /api/comparisons` | `{sourceEnvironmentId, targetEnvironmentId, rules?}` → comparison + report |
| `GET /api/comparisons?projectId&page&limit` · `GET/DELETE /api/comparisons/:id` | History |
| `POST /api/scanner/analyze` | multipart `files[]` + `environmentId` (+ `reportId` to attach) or JSON `{environmentId, sources[]}` |
| `GET /api/reports` · `GET /api/reports/:id` · `GET /api/reports/:id/export?format=json\|pdf` | Reports |
| `GET /api/dashboard/stats` | Dashboard aggregates |
| `GET /api/health` | Liveness |

Example:
```bash
curl -c jar -H 'Content-Type: application/json' -d '{"email":"me@example.com","password":"Password123"}' localhost:5000/api/auth/login
curl -b jar -X POST -H 'Content-Type: application/json' \
  -d '{"sourceEnvironmentId":"…","targetEnvironmentId":"…"}' localhost:5000/api/comparisons
```

### How the comparison and score work
For the **target** environment (the one you plan to deploy to) EnvDrift runs these checks against the **baseline**:

| Check | Severity |
|---|---|
| Required variable missing in target | Critical |
| Required variable present but empty | High |
| Variable in baseline but absent in target | Medium |
| Variable only in target | Low |
| "Same everywhere" variable differs | High |
| Secret-like variable has the *same* value in both environments | Medium |
| Type change (e.g. number → string) for unclassified variable | Low |
| Duplicate declaration in target file | Low |
| Environment-specific or unclassified value differences | Info (no penalty) |
| Production: debug on / `NODE_ENV=development` / wildcard CORS / localhost endpoint / placeholder value | High (Staging: Low–Medium) |
| Production: plain `http://` endpoint, short signing secret | Medium (Staging: Low) |
| Source scan: variable used in code but not configured | High |
| Source scan: configured but never referenced | Low (Info when dynamic access prevents certainty) |

**Score = 100 − Σ penalties**, floored at 0, with penalties Critical 25 · High 15 · Medium 7 · Low 3 · Info 0. Status: *Needs attention* if any critical finding or score < 60; *Needs review* if any high finding or score < 85; otherwise *Ready*. Each report lists every deduction.

### How the scanner works
Files are parsed (never executed) with `@babel/parser` (JSX and TypeScript plugins) and walked with `@babel/traverse`. It recognises `process.env.X`, `process.env["X"]`, `import.meta.env.X`, destructuring (`const {A, B: b} = process.env`), optional chaining and TS assertions/non-null (`(process.env as any).X`, `process.env.X!`). Dynamic keys, rest-destructuring, aliases and whole-object use are reported as *unresolved* instead of being guessed.

## Installation and setup
**Prerequisites:** Node.js 22.12+ (required by Vitest 5), a MongoDB Atlas cluster (or local MongoDB), Git.

```bash
git clone <your-repo-url> envdrift && cd envdrift
npm run install:all                 # installs server + client dependencies

cp server/.env.example server/.env  # then edit it:
#   MONGODB_URI=<your Atlas connection string>
#   JWT_SECRET=<32+ random chars>  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
#   CLIENT_ORIGIN=http://localhost:5173
```
**MongoDB Atlas:** create a free cluster → Database Access: add a user → Network Access: allow your IP → "Connect → Drivers" and copy the URI (include a database name, e.g. `…mongodb.net/envdrift`).

### Run (development)
```bash
npm run server     # API on http://localhost:5000
npm run client     # Vite on http://localhost:5173 (proxies /api to the API)
```
Open http://localhost:5173, register, and try the files in `samples/` (see `samples/README.md`).

### Production build
```bash
npm run build
# Option A - single host: set SERVE_CLIENT=true and NODE_ENV=production in server/.env, then
npm start          # serves API + built client from one origin (use HTTPS; HSTS/CSP are on)
# Option B - split hosts (e.g. Render API + Vercel client): set VITE_API_URL at client build time,
#   CLIENT_ORIGIN to the client URL, and COOKIE_SAMESITE=none (HTTPS required).
```

## Testing
```bash
npm test                 # server (Vitest + Supertest + real MongoDB) then client (Vitest + RTL)
npm --prefix server run coverage
BASE=http://localhost:5000 npm run smoke   # end-to-end check against a running API
```
Server tests start a real in-memory `mongod` through `mongodb-memory-server` (downloaded automatically on first run; set `MONGOMS_SYSTEM_BINARY=/path/to/mongod` to use your own).

Covered: authentication (hashing, cookie flags, validation, no account enumeration, tampered tokens), project and environment CRUD with ownership and cascade deletes, `.env`/JSON parsing, every upload edge case (empty file, invalid JSON, duplicates, wrong extension, oversize, binary, too many keys, unauthenticated), the comparison engine (missing/extra/modified/consistent, risky production settings, rules, duplicates), scoring, the scanner (dot/bracket/destructuring/`import.meta.env`/TS/TSX/dynamic/alias/parse errors), history, JSON and PDF export, dashboard aggregation, cross-user isolation, and that **no raw secret ever reaches MongoDB or an API response**. Frontend tests cover form validation, protected routing, loading/empty/error states, upload validation and the report view.

## Security considerations
- **Secrets are never stored or returned.** Uploads live in memory (Multer memory storage). Per-variable *safe metadata* is saved: type, "looks secret", length, derived flags and a keyed **HMAC fingerprint** (lets two values be compared for equality without storing them; a database leak alone cannot be used to brute-force low-entropy values). Fingerprints are stripped from every API response.
- Uploaded configuration and source files are **parsed, never executed** or `eval`'d. JSON parse errors do not echo file content.
- Passwords: bcrypt. Sessions: JWT in an `HttpOnly`, `SameSite`, `Secure`-in-production cookie. Login errors are identical for unknown email and wrong password.
- **CSRF defence in depth:** `SameSite` cookies plus an `Origin` allow-list check on state-changing requests.
- Helmet (CSP, HSTS, …), strict CORS with credentials, rate limits (global + stricter on login/register), Zod validation on every input, ObjectId validation, request-size and file-size limits (256 KB config, 512 KB source, 25 files), extension allow-lists.
- Ownership enforced in every query (`user` filter); other users' resources return 404.
- Generic 500 messages; stack traces are never sent to clients.

## Known limitations
- Configuration audit only – cannot prove a deployment will succeed or detect runtime-only problems.
- Values are compared by fingerprint, so EnvDrift cannot show *what* differs, only *that* it differs. Value-based risk checks run on traits extracted at upload time (e.g. wildcard, `http://`, localhost, placeholder, length, truthiness of non-secret flags).
- Scanner: static analysis of JS/TS only; no tracking through aliases, dynamic keys, build-time replacement plugins or config loaders; "unused" means "unused in the files you scanned". Multi-line quoted values in `.env` are not supported. JSON duplicate keys cannot be detected (the parser keeps the last).
- Secret detection is name- and URL-credential-based (heuristic).
- A signed-in session stays valid until it expires (no server-side revocation list).
- Screenshots and CodeZero usage notes must be added by the author (see below).

## Future improvements
GitHub repository scanning via a read-only app, CI check (`envdrift audit` returning a non-zero exit code), shared team projects and roles, `.env` multi-line values, Python/Go scanners, secret-manager integrations (reference checks only), drift alerts via email/Slack, rule templates per framework, refresh-token rotation and session revocation.

## AI-assisted development using CodeZero
> **Author's note – complete this section yourself.** It must describe 3–5 things you *actually* did with CodeZero. Nothing below has been filled in on your behalf, and nothing should be claimed that did not happen.

For each real activity, record:

| # | What I asked CodeZero to do | What it produced / how it helped | What I independently verified (tests run, code read, behaviour checked) | Final outcome |
|---|---|---|---|---|
| 1 | _e.g. "…"_ | | | |
| 2 | | | | |
| 3 | | | | |

*Tip: keep a log while you work – paste the prompt, note what you changed after reviewing the output, and which test or manual check confirmed it.*

## License
MIT – educational / assessment project.
