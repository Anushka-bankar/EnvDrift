# EnvDrift – Smart Deployment Readiness Auditor

> Find environment-configuration problems **before** you deploy.

EnvDrift is a MERN application that compares the configuration of Development, Staging and Production, scans JavaScript/TypeScript source for the environment variables the code really uses, and produces a transparent deployment-readiness report. Built as a technical assessment for a Software Developer Intern role at Frigga Cloud Labs.

## Contents

1. [Problem statement](#problem-statement)
2. [Proposed solution](#proposed-solution)
3. [Features](#features)
4. [Technology stack](#technology-stack)
5. [Architecture](#architecture)
6. [Screenshots](#screenshots)
7. [Database design](#database-design)
8. [API documentation](#api-documentation)
9. [Installation and setup](#installation-and-setup)
10. [Testing](#testing)
11. [Security considerations](#security-considerations)
12. [Known limitations](#known-limitations)
13. [Future improvements](#future-improvements)
14. [AI-assisted development using Code0](#ai-assisted-development-using-code0)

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

**Frontend:** React 19, Vite, Tailwind CSS 4, React Router, Axios, Lucide, Recharts.

**Backend:** Node.js, Express 5, Mongoose, MongoDB Atlas, JWT, bcryptjs, Zod, Multer (memory storage), Helmet, express-rate-limit, @babel/parser, @babel/traverse, PDFKit.

**Testing:** Vitest, Supertest, mongodb-memory-server, React Testing Library.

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
    C --> D[Config describer: safe metadata + HMAC fingerprints]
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

```text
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
│   └── tests/         unit + integration tests
├── samples/           fake demo files (see samples/README.md)
├── scripts/smoke.js   end-to-end check against a running API
└── docs/              screenshots folder, interview guide
```

## Screenshots

### Dashboard

![EnvDrift Dashboard](docs/screenshots/dashboard.webp)

### Environment Comparison Report

![Comparison Report](docs/screenshots/compare-report.webp)

### Environment Management

![Environments](docs/screenshots/environments.webp)

### Source Scanner

![Source Scanner](docs/screenshots/scanner.webp)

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
| `environments` | user, project, name, type (development/staging/production) | unique `(project, type)` |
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
git clone https://github.com/Anushka-bankar/EnvDrift.git envdrift
cd envdrift

npm run install:all
```

Create the backend environment file:

```bash
cp server/.env.example server/.env
```

Then edit `server/.env` and configure:

```env
MONGODB_URI=<your Atlas connection string>
JWT_SECRET=<32+ random characters>
CLIENT_ORIGIN=http://localhost:5173
```

Generate a secure JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**MongoDB Atlas:** create a free cluster → Database Access: add a user → Network Access: allow your IP → "Connect → Drivers" and copy the URI (include a database name, e.g. `…mongodb.net/envdrift`).

### Run (development)

```bash
npm run server
npm run client
```

The API runs on `http://localhost:5000` and the Vite frontend runs on `http://localhost:5173` (proxies `/api` to the API).

Open `http://localhost:5173`, register, and try the files in `samples/` (see `samples/README.md`).

### Production build

```bash
npm run build
```

**Option A – single host:** set `SERVE_CLIENT=true` and `NODE_ENV=production` in `server/.env`, then run:

```bash
npm start
```

This serves the API and built client from one origin. Use HTTPS; HSTS/CSP are enabled.

**Option B – split hosts:** for example, Render API + Vercel client. Set `VITE_API_URL` at client build time, `CLIENT_ORIGIN` to the client URL, and `COOKIE_SAMESITE=none` (HTTPS required).

## Testing

Run the complete test suites from the project root:

```bash
npm test
```

Run backend coverage:

```bash
npm --prefix server run coverage
```

Run the smoke test against a running API:

```bash
BASE=http://localhost:5000 npm run smoke
```

The backend tests use `mongodb-memory-server`. The server test script pins the MongoDB binary to version `7.0.14` using `cross-env` to provide consistent test execution on Windows.

The backend test script is configured as:

```json
"test": "cross-env MONGOMS_VERSION=7.0.14 vitest run"
```

### Verified test results

The following results were obtained during local verification:

| Test suite | Test files passed | Tests passed |
|---|---:|---:|
| Backend | 9 | 87 |
| Frontend | 4 | 21 |
| **Total** | **13** | **108** |

The frontend production build also completed successfully using Vite.

The backend dependency audit reported **0 vulnerabilities** after updating the `minimatch` override to version `11.0.10`.

Covered: authentication (hashing, cookie flags, validation, no account enumeration, tampered tokens), project and environment CRUD with ownership and cascade deletes, `.env`/JSON parsing, upload edge cases, the comparison engine, scoring, the scanner, history, JSON and PDF export, dashboard aggregation, cross-user isolation, and that **no raw secret ever reaches MongoDB or an API response**. Frontend tests cover form validation, protected routing, loading/empty/error states, upload validation and the report view.

## Security considerations

- **Secrets are never stored or returned.** Uploads live in memory (Multer memory storage). Per-variable *safe metadata* is saved: type, "looks secret", length, derived flags and a keyed **HMAC fingerprint** (lets two values be compared for equality without storing them; a database leak alone cannot be used to brute-force low-entropy values). Fingerprints are stripped from every API response.
- Uploaded configuration and source files are **parsed, never executed** or `eval`'d. JSON parse errors do not echo file content.
- Passwords: bcrypt. Sessions: JWT in an `HttpOnly`, `SameSite`, `Secure`-in-production cookie. Login errors are identical for unknown email and wrong password.
- **CSRF defence in depth:** `SameSite` cookies plus an `Origin` allow-list check on state-changing requests.
- Helmet (CSP, HSTS, …), strict CORS with credentials, rate limits (global + stricter on login/register), Zod validation, ObjectId validation, request-size and file-size limits, extension allow-lists.
- Ownership enforced in every query (`user` filter); other users' resources return 404.
- Generic 500 messages; stack traces are never sent to clients.

## Known limitations

- Configuration audit only – cannot prove a deployment will succeed or detect runtime-only problems.
- Values are compared by fingerprint, so EnvDrift cannot show *what* differs, only *that* it differs. Value-based risk checks run on traits extracted at upload time (e.g. wildcard, `http://`, localhost, placeholder, length, truthiness of non-secret flags).
- Scanner: static analysis of JS/TS only; no tracking through aliases, dynamic keys, build-time replacement plugins or config loaders; "unused" means "unused in the files you scanned". Multi-line quoted values in `.env` are not supported. JSON duplicate keys cannot be detected (the parser keeps the last).
- Secret detection is name- and URL-credential-based (heuristic).
- A signed-in session stays valid until it expires (no server-side revocation list).
- PDF report layout may need further refinement.

## Future improvements

GitHub repository scanning via a read-only app, CI check (`envdrift audit` returning a non-zero exit code), shared team projects and roles, `.env` multi-line values, Python/Go scanners, secret-manager integrations (reference checks only), drift alerts via email/Slack, rule templates per framework, refresh-token rotation and session revocation.

## AI-assisted development using Code0

Code0 was used as an AI development assistant for code review and a dashboard runtime-safety improvement. Its suggestions were reviewed against the source code and application behaviour before being accepted.

| # | Activity | How Code0 helped | What I independently verified | Outcome |
|---|---|---|---|---|
| 1 | Backend comparison controller review | Reviewed the comparison controller's responsibilities, ownership checks, comparison flow, report generation and potential error-handling concerns. | Reviewed the Code0 analysis. This was an initial review; individual concerns were not all independently verified against the complete controller implementation. | Improved understanding of the backend comparison workflow and areas requiring further inspection. |
| 2 | API routes review | Reviewed route organization, authentication middleware placement, rate limiting and validation middleware. | Inspected `server/routes/index.js` and confirmed that protected routes follow `requireAuth`, while registration and login use rate limiting. | Better understanding of API security and route-level validation. |
| 3 | Dashboard component review | Reviewed dashboard data fetching, loading/error states and readiness chart mapping. | Inspected the Dashboard component and verified the API call, loading/error states and the possibility of an unexpected readiness key causing an error. | Identified a potential runtime-safety improvement. |
| 4 | Dashboard runtime-safety improvement | Asked Code0 for a minimal fix to handle unexpected readiness keys in the dashboard readiness chart. | Reviewed and applied the suggested optional-chaining and fallback-label/color logic. Checked dashboard rendering and reran the frontend test suite. | Dashboard handles unknown readiness keys more safely while preserving existing behaviour for known keys. |

Code0 was used to assist with analysis and debugging. Its suggestions were not accepted automatically; source code, application behaviour and test results were reviewed before applying the change.

## License

MIT – educational / assessment project.