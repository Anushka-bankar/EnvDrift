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

Applications run in several environments, each with its own configuration (`DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, `CORS_ORIGIN`, …). When code adds or changes a variable, the matching settings are often forgotten in one environment.

The result can be missing or empty variables, `DEBUG=true` or `NODE_ENV=development` in production, wildcard CORS, `http://` endpoints, unused configuration variables, and failed or insecure deployments.

Comparing files manually is slow and error-prone. A plain text diff can also be misleading because many differences between environments are intentional.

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
    MW[Helmet, CORS, origin check, rate limit, auth] --> R[Routes]
    R --> C[Controllers]
    C --> P[Parsers .env / JSON]
    C --> D[Config describer]
    C --> E[Comparison engine]
    C --> S[Source scanner - Babel AST]
    E --> B[Report builder + scoring]
    S --> B
    C --> PDF[PDF export]
  end

  DB[(MongoDB Atlas)]
  UI -->|JSON API + HTTP-only cookie| MW
  C <--> DB
```

**Data flow for a comparison:**

Upload → Multer keeps the file in RAM → parser → `describeEntries` turns each value into safe metadata (type, "looks secret", length, a keyed fingerprint, derived flags such as `isWildcard`) → raw text is discarded → only metadata is saved.

`POST /api/comparisons` loads the latest metadata of two environments, runs the pure `compareConfigs()` function with the project's rules, `buildAnalysis()` computes the score, and the report and history entry are stored.

### Project structure

```text
envdrift/
├── client/            React app (pages, components, context, hooks, services, tests)
├── server/
│   ├── config/        env validation, DB connection
│   ├── controllers/   HTTP handlers
│   ├── middleware/    auth, validation, errors, origin check
│   ├── models/        User, Project, Environment, ConfigurationMetadata,
│   │                 ComparisonHistory, AnalysisReport
│   ├── routes/        API routing
│   ├── services/      comparisonEngine, scanner, scoring, reportBuilder,
│   │                 configDescriber, pdfReport, rules
│   ├── utils/         parsers, fingerprint, file helpers
│   └── tests/         unit + integration tests
├── samples/           fake demo files (see samples/README.md)
├── scripts/smoke.js   end-to-end check against a running API
└── docs/
    └── screenshots/   application screenshots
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
  ENVIRONMENT ||--o{ CONFIGURATION_METADATA : versions
  PROJECT ||--o{ COMPARISON_HISTORY : records
  COMPARISON_HISTORY ||--|| ANALYSIS_REPORT : details
  ENVIRONMENT ||--o{ COMPARISON_HISTORY : source_target
```

| Collection | Key fields | Indexes |
|---|---|---|
| `users` | name, email, passwordHash (never returned) | unique `email` |
| `projects` | user, name, description, type, `rules{required, consistent, environmentSpecific}` | unique `(user, name)` |
| `environments` | user, project, name, type (development/staging/production) | unique `(project, type)` |
| `configurationmetadatas` | environment, version, fileName, format, keyCount, duplicateKeys, warnings, `variables[{name, valueType, sensitive, empty, fingerprint, traits}]` | unique `(environment, version desc)` |
| `comparisonhistories` | project, source/target, issueCount, score, status, report | `(user, createdAt desc)` |
| `analysisreports` | findings[], passedChecks[], summary, score, recommendations[], sourceScan, rules snapshot | `user`, `project` |

There is deliberately no field that can hold a raw configuration value or source code.

## API documentation

All responses use:

```json
{
  "success": true,
  "data": {}
}
```

or:

```json
{
  "success": false,
  "message": "Error message",
  "details": []
}
```

All routes except register, login, logout and health require the authentication cookie. Resources owned by other users return `404`.

| Method & path | Purpose |
|---|---|
| `POST /api/auth/register` · `login` · `logout` | Account + session cookie |
| `GET /api/auth/me` · `PUT /api/auth/profile` · `PUT /api/auth/password` | Current user and settings |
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

### Example API requests

```bash
curl -c jar -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"Password123"}' \
  localhost:5000/api/auth/login

curl -b jar -X POST -H 'Content-Type: application/json' \
  -d '{"sourceEnvironmentId":"…","targetEnvironmentId":"…"}' \
  localhost:5000/api/comparisons
```

### How the comparison and score work

For the **target** environment (the one you plan to deploy to), EnvDrift runs these checks against the **baseline**:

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

**Score = 100 − Σ penalties**, floored at 0, with penalties:

- Critical: 25
- High: 15
- Medium: 7
- Low: 3
- Info: 0

Status:

- **Needs attention:** any critical finding or score below 60.
- **Needs review:** any high finding or score below 85.
- **Ready:** otherwise.

Each report lists every deduction.

### How the scanner works

Files are parsed (never executed) with `@babel/parser` (JSX and TypeScript plugins) and walked with `@babel/traverse`.

It recognises:

- `process.env.X`
- `process.env["X"]`
- `import.meta.env.X`
- Destructuring (`const {A, B: b} = process.env`)
- Optional chaining
- TypeScript assertions/non-null (`(process.env as any).X`, `process.env.X!`)

Dynamic keys, rest-destructuring, aliases and whole-object use are reported as unresolved instead of being guessed.

## Installation and setup

### Prerequisites

- Node.js 22.12+
- MongoDB Atlas cluster or local MongoDB
- Git

### Clone the repository

```bash
git clone https://github.com/Anushka-bankar/EnvDrift.git
cd EnvDrift

npm run install:all
```

### Configure environment variables

Create your server environment file:

```bash
cp server/.env.example server/.env
```

Update the required values in `server/.env`:

```env
MONGODB_URI=<your MongoDB connection string>
JWT_SECRET=<your 32+ character random secret>
CLIENT_ORIGIN=http://localhost:5173
```

Generate a secure JWT secret using:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**MongoDB Atlas setup:**

1. Create a free MongoDB Atlas cluster.
2. Open Database Access and create a database user.
3. Open Network Access and allow your IP address.
4. Select Connect → Drivers and copy the connection string.
5. Include a database name in the URI, such as `envdrift`.

Never commit your `.env` file or expose your database credentials.

### Run in development

Open two terminals from the project root.

**Terminal 1 – Backend**

```bash
npm run server
```

API runs at:

```text
http://localhost:5000
```

**Terminal 2 – Frontend**

```bash
npm run client
```

Vite runs at:

```text
http://localhost:5173
```

Open the frontend, register an account, create a project and environments, and try the sample files in `samples/` (see `samples/README.md`).

### Production build

```bash
npm run build
```

**Option A – Single host**

Set `SERVE_CLIENT=true` and `NODE_ENV=production` in `server/.env`, then run:

```bash
npm start
```

This serves the API and built client from one origin. Use HTTPS in production.

**Option B – Separate hosts**

For example, deploy the API on Render and the client on Vercel:

- Set `VITE_API_URL` at client build time.
- Set `CLIENT_ORIGIN` to the deployed client URL.
- Set `COOKIE_SAMESITE=none` (HTTPS required).

## Testing

Run the test suites:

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

### Test results

The following results were obtained during the assessment verification:

| Test suite | Test files | Tests | Result |
|---|---:|---:|---|
| Backend (Vitest + Supertest) | 9 | 87 | Passed |
| Frontend (Vitest + React Testing Library) | 4 | 21 | Passed |
| **Total** | **13** | **108** | **Passed** |

The backend tests use `mongodb-memory-server`. The test environment was verified using MongoDB binary version `7.0.14`.

The frontend production build was also completed successfully during verification.

### Areas covered by tests

Backend tests cover:

- Authentication, password hashing, cookie flags and validation.
- Project and environment CRUD, ownership and cascading deletes.
- `.env` and JSON parsing.
- Upload validation, including empty files, invalid JSON, duplicates, wrong extensions, oversized files and binary input.
- Comparison engine checks for missing, extra, modified and consistent variables.
- Risky production settings and project rules.
- Readiness scoring.
- Source scanner analysis for dot access, bracket access, destructuring, `import.meta.env`, TypeScript, TSX, dynamic access and parsing errors.
- Comparison history and report export.
- Dashboard aggregation.
- Cross-user data isolation.
- Protection against raw secrets being stored in MongoDB or returned in API responses.

Frontend tests cover form validation, protected routing, loading/empty/error states, upload validation and the report view.

## Security considerations

- **Secrets are never stored or returned.** Uploads live in memory using Multer memory storage. Per-variable safe metadata is saved: type, "looks secret", length, derived flags and a keyed HMAC fingerprint. This allows values to be compared without storing their original contents. Fingerprints are stripped from API responses.
- Uploaded configuration and source files are parsed, never executed or `eval`'d. JSON parse errors do not echo file content.
- Passwords use bcrypt hashing.
- Sessions use JWT in an `HttpOnly`, `SameSite`, `Secure`-in-production cookie.
- Login errors are identical for unknown email and wrong password.
- **CSRF defence in depth:** `SameSite` cookies plus an Origin allow-list check on state-changing requests.
- Helmet, strict CORS with credentials, rate limits, Zod validation, ObjectId validation, request-size and file-size limits, and extension allow-lists are used.
- Ownership is enforced in database queries using the user filter. Other users' resources return `404`.
- Generic 500 messages are returned; stack traces are not sent to clients.

## Known limitations

- Configuration audit only – cannot prove a deployment will succeed or detect runtime-only problems.
- Values are compared by fingerprint, so EnvDrift cannot show *what* differs, only *that* it differs. Value-based risk checks run on traits extracted at upload time (e.g. wildcard, `http://`, localhost, placeholder, length, truthiness of non-secret flags).
- Scanner: static analysis of JS/TS only; no tracking through aliases, dynamic keys, build-time replacement plugins or config loaders. "Unused" means "unused in the files you scanned".
- Multi-line quoted values in `.env` are not supported.
- JSON duplicate keys cannot be detected (the parser keeps the last).
- Secret detection is name- and URL-credential-based (heuristic).
- A signed-in session stays valid until it expires (no server-side revocation list).
- PDF report layout may need further refinement, particularly spacing and page-break handling.

## Future improvements

- GitHub repository scanning via a read-only app.
- CI check (`envdrift audit` returning a non-zero exit code).
- Shared team projects and roles.
- Multi-line `.env` values.
- Python and Go source scanners.
- Secret-manager integrations (reference checks only).
- Drift alerts via email/Slack.
- Rule templates per framework.
- Refresh-token rotation and session revocation.

## AI-assisted development using Code0

Code0 was used as a development assistant during the development and review of EnvDrift. It helped with understanding existing code, reviewing API routes and React components, identifying potential issues, and suggesting a targeted improvement.

The suggestions were reviewed before being applied. Implementation decisions and independent verification remained my responsibility.

| # | What I asked Code0 to do | What it produced / how it helped | What I independently verified | Final outcome |
|---|---|---|---|---|
| 1 | Review `server/controllers/comparison.controller.js` | Explained the controller's responsibilities, comparison flow, report creation and potential edge cases. | Reviewed the Code0 analysis. Not every suggested concern was independently verified. | Improved my understanding of the comparison controller and identified areas for further review. |
| 2 | Review `server/routes/index.js` | Identified route protection, authentication rate limiting and areas needing closer validation review. | Read the route definitions and confirmed that routes after `router.use(requireAuth)` are protected and registration/login use rate limiting. | Confirmed the API routing structure and identified areas for further inspection. |
| 3 | Review the React Dashboard component | Explained the dashboard data-fetching flow and identified a possible runtime issue when an unexpected readiness key was returned. | Inspected the component, including its API call and loading, error and empty states. | Identified a defensive-rendering improvement for the readiness chart. |
| 4 | Suggest a minimal fix for unknown readiness keys in the Dashboard chart | Suggested optional chaining and fallback values for chart labels and colors. | Reviewed the suggested code, checked that the dashboard rendered and ran the frontend test suite (21 tests across 4 files). | Applied a defensive fallback so unexpected readiness keys do not cause the chart mapping to fail. |

### Example of the Code0-assisted improvement

The Dashboard readiness chart originally accessed the status metadata directly. An unexpected readiness key could result in an undefined property access.

The suggested defensive approach uses optional chaining and fallback values:

```js
const pie = Object.entries(readiness)
  .map(([k, v]) => ({
    name: statusMeta[k]?.label ?? k,
    value: v,
    color: statusMeta[k]?.color ?? '#94a3b8',
  }))
  .filter((d) => d.value > 0);
```

This preserves the existing labels and colors for known statuses while providing fallback values for unknown keys.

Code0 assisted with analysis and suggestions, while implementation decisions and verification remained my responsibility.

## License

MIT – educational / assessment project.
