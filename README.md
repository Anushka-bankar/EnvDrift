# EnvDrift – Smart Deployment Readiness Auditor

> Find environment-configuration problems before you deploy.

EnvDrift is a MERN-based application that helps developers identify configuration inconsistencies and deployment risks across Development, Staging and Production environments.

It compares environment configurations, scans JavaScript and TypeScript source files for environment-variable usage, identifies potential risks and generates deployment-readiness reports.

Developed as a technical assessment project for the Software Developer Intern role at Frigga Cloud Labs.

---

## Table of Contents

1. Problem Statement
2. Proposed Solution
3. Features
4. Technology Stack
5. Application Architecture
6. Key Functional Modules
7. Screenshots
8. Database Design
9. API Documentation
10. Comparison and Readiness Scoring
11. Source Scanner
12. Installation and Setup
13. Testing and Verification
14. Security Considerations
15. Known Limitations
16. Future Improvements
17. AI-Assisted Development Using Code0

---

## 1. Problem Statement

Modern applications usually run across multiple environments, such as Development, Staging and Production. Each environment has its own configuration variables, including:

- `DATABASE_URL`
- `JWT_SECRET`
- `NODE_ENV`
- `CORS_ORIGIN`
- `API_URL`

When developers add, remove or modify configuration variables in the application code, they may forget to update the corresponding environment configuration.

This can result in:

- Missing or empty environment variables.
- Development settings accidentally enabled in Production.
- Wildcard CORS configurations.
- Localhost URLs being used in Production.
- Unused or unnecessary configuration variables.
- Deployment failures and security risks.

Manually comparing configuration files is time-consuming and error-prone. A simple text comparison also cannot distinguish intentional differences from potentially dangerous configuration changes.

## 2. Proposed Solution

EnvDrift provides a centralised way to audit configuration across environments.

The application allows developers to:

- Upload `.env`, `.env.example` or JSON configuration files.
- Compare configurations between two environments.
- Identify missing, extra, modified and inconsistent variables.
- Configure project-specific comparison rules.
- Scan JavaScript and TypeScript source code for environment-variable references.
- Identify variables used in code but missing from configuration.
- Calculate a deployment-readiness score.
- View findings, recommendations and previous analysis reports.
- Export reports in JSON and PDF formats.

The readiness score is transparent: each finding has a severity and documented penalty.

**Note:** EnvDrift is a configuration-auditing tool. It helps identify potential deployment risks but does not guarantee that an application will deploy successfully.

## 3. Features

| Module | Description |
|---|---|
| Authentication | Registration, login and logout with bcrypt password hashing and JWT-based HTTP-only cookie authentication. |
| Dashboard | Displays project statistics, readiness scores, findings, severity summaries, score trends and recent activity. |
| Project Management | Create, view, update and delete projects, with project-specific comparison rules. |
| Environment Management | Manage Development, Staging and Production environments. |
| Configuration Upload | Upload or paste `.env` and JSON configuration files, with version history and parsing warnings. |
| Configuration Comparison | Detect missing, extra, modified and consistent variables. |
| Comparison Rules | Configure required, same-everywhere and environment-specific variables. |
| Source Scanner | Analyse JavaScript and TypeScript files to detect environment-variable references. |
| Readiness Analysis | Generate severity-based findings, readiness scores and recommendations. |
| Report History | Save and revisit previous comparisons and analysis reports. |
| Report Export | Export analysis reports in JSON and PDF formats. |
| User Data Isolation | Restrict access to resources owned by the authenticated user. |

## 4. Technology Stack

### Frontend
- React 19
- Vite
- Tailwind CSS 4
- React Router
- Axios
- Recharts
- Lucide React

### Backend
- Node.js
- Express 5
- MongoDB
- Mongoose
- JWT
- bcryptjs
- Zod
- Multer
- Helmet
- express-rate-limit
- Babel Parser
- Babel Traverse
- PDFKit

### Testing
- Vitest
- Supertest
- mongodb-memory-server
- React Testing Library

### Development Tools
- Visual Studio Code
- Git and GitHub
- MongoDB Atlas
- Code0

Design decision: Monaco Editor was not included because the paste-and-upload workflow provides the required configuration input without introducing an additional large dependency.

## 5. Application Architecture

EnvDrift follows a client-server architecture.

- React provides the user interface.
- Express exposes REST APIs.
- Middleware handles authentication, validation and request security.
- Controllers handle application requests.
- Services contain comparison, scanning and report-generation logic.
- MongoDB stores users, projects, environments and analysis metadata.

### Architecture Diagram

```mermaid
flowchart LR
    A[React + Vite Frontend] -->|REST API| B[Express Server]
    B --> C[Middleware]
    C --> D[Routes]
    D --> E[Controllers]
    E --> F[Configuration Parser]
    E --> G[Comparison Engine]
    E --> H[Source Scanner]
    E --> I[Report Builder]
    F --> J[(MongoDB)]
    G --> J
    H --> I
    I --> J
    I --> K[JSON / PDF Reports]
```

### Configuration Comparison Data Flow

1. The user uploads a configuration file.
2. Multer receives the file using memory storage.
3. The parser extracts configuration entries.
4. The configuration describer converts values into safe metadata.
5. Raw configuration values are discarded.
6. Metadata is stored in MongoDB.
7. The comparison engine compares the selected environments.
8. The analysis service generates findings and a readiness score.
9. The report and comparison history are stored.
10. The frontend displays the results.

### Project Structure

```text
EnvDrift/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── services/
│   │   └── tests/
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── tests/
│   └── package.json
├── samples/
├── scripts/
├── docs/
│   └── screenshots/
├── package.json
└── README.md
```

## 6. Key Functional Modules

### 6.1 User Authentication
- User registration and login.
- Password hashing using bcrypt.
- JWT-based authentication using HTTP-only cookies.
- Protected application routes.

### 6.2 Project and Environment Management
- Create and manage projects.
- Configure Development, Staging and Production environments.
- Maintain environment-specific configurations.

### 6.3 Configuration Comparison
- Compare two selected environments.
- Identify missing, extra and modified variables.
- Apply project-specific comparison rules.
- Generate findings and recommendations.

### 6.4 Deployment Readiness Analysis
- Calculate readiness scores.
- Categorise findings by severity.
- Highlight potentially unsafe production configuration.
- Maintain comparison and report history.

### 6.5 Source Code Scanner
- Analyse JavaScript and TypeScript source files.
- Detect environment-variable references.
- Identify missing and unreferenced configuration variables.
- Display scan findings.

### 6.6 Reports and Settings
- View previous comparison reports.
- Export reports in JSON and PDF formats.
- Update profile settings.

## 7. Screenshots

The following screenshots demonstrate the main application workflows.

### Dashboard

![EnvDrift Dashboard](docs/screenshots/dashboard.webp)

### Environment Comparison Report

![Environment Comparison Report](docs/screenshots/compare-report.webp)

### Environment Management

![Environment Management](docs/screenshots/environments.webp)

### Source Scanner

![Source Scanner](docs/screenshots/scanner.webp)

## 8. Database Design

EnvDrift uses MongoDB with Mongoose models.

### Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    PROJECT ||--o{ ENVIRONMENT : contains
    ENVIRONMENT ||--o{ CONFIGURATION_METADATA : versions
    PROJECT ||--o{ COMPARISON_HISTORY : records
    COMPARISON_HISTORY ||--|| ANALYSIS_REPORT : generates
```

### Main Collections

| Collection | Purpose |
|---|---|
| `users` | Stores user account details and password hashes. |
| `projects` | Stores project information and comparison rules. |
| `environments` | Stores Development, Staging and Production environment details. |
| `configurationmetadatas` | Stores configuration metadata and version information. |
| `comparisonhistories` | Stores comparison history and summary information. |
| `analysisreports` | Stores findings, scores, recommendations and report details. |

**Important:** Raw configuration values and uploaded source-code contents are not stored as report metadata.

## 9. API Documentation

All API responses follow a consistent JSON structure.

### Successful Response

```json
{
  "success": true,
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "message": "Error message",
  "details": []
}
```

### API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a user. |
| POST | `/api/auth/login` | Authenticate a user. |
| POST | `/api/auth/logout` | Log out a user. |
| GET | `/api/auth/me` | Get current user information. |
| PUT | `/api/auth/profile` | Update profile details. |
| PUT | `/api/auth/password` | Change password. |
| POST | `/api/projects` | Create a project. |
| GET | `/api/projects` | List projects. |
| GET | `/api/projects/:id` | Get project details. |
| PUT | `/api/projects/:id` | Update a project. |
| DELETE | `/api/projects/:id` | Delete a project. |
| POST | `/api/projects/:id/environments` | Create environments. |
| GET | `/api/projects/:id/environments` | List project environments. |
| GET | `/api/environments/:id` | Get environment details. |
| PUT | `/api/environments/:id` | Update an environment. |
| DELETE | `/api/environments/:id` | Delete an environment. |
| POST | `/api/environments/:id/configurations` | Upload configuration. |
| GET | `/api/environments/:id/configurations` | Get configuration history. |
| POST | `/api/comparisons` | Compare two environments. |
| GET | `/api/comparisons` | List comparison history. |
| GET | `/api/comparisons/:id` | Get a comparison. |
| DELETE | `/api/comparisons/:id` | Delete a comparison. |
| POST | `/api/scanner/analyze` | Analyse source files. |
| GET | `/api/reports` | List reports. |
| GET | `/api/reports/:id` | Get a report. |
| GET | `/api/reports/:id/export` | Export a report. |
| GET | `/api/dashboard/stats` | Get dashboard statistics. |
| GET | `/api/health` | Health check. |

All routes other than registration, login, logout and health require authentication. Resource ownership is enforced by the backend.

## 10. Comparison and Readiness Scoring

EnvDrift compares a selected source environment (baseline) with a target environment.

The target represents the environment being evaluated for deployment.

### Checks Performed

| Finding | Severity |
|---|---|
| Required variable missing in target | Critical |
| Required variable present but empty | High |
| Variable present in baseline but absent in target | Medium |
| Variable present only in target | Low |
| Same-everywhere variable has different values | High |
| Secret-like variable has the same value in both environments | Medium |
| Type change in an unclassified variable | Low |
| Duplicate declaration in target configuration | Low |
| Environment-specific or unclassified value differences | Info |
| Risky Production settings, such as debug mode, wildcard CORS or localhost URLs | High |
| Plain HTTP endpoint or short signing secret in Production | Medium |
| Variable used in source code but missing from configuration | High |
| Configured variable not referenced in scanned source files | Low or Info |

Severity may vary according to the environment and configured project rules.

### Readiness Score

The readiness score is calculated as:

**Score = 100 − Total Finding Penalties**

The score is floored at zero.

| Severity | Penalty |
|---|---:|
| Critical | 25 |
| High | 15 |
| Medium | 7 |
| Low | 3 |
| Info | 0 |

### Readiness Status

- Needs Attention: Any critical finding or score below 60.
- Needs Review: Any high finding or score below 85.
- Ready: Otherwise.

Each report explains the findings and deductions contributing to the final score.

## 11. Source Scanner

The source scanner uses `@babel/parser` and `@babel/traverse` to analyse JavaScript and TypeScript source files.

It performs static analysis rather than executing the uploaded code.

### Supported References

- `process.env.VARIABLE`
- `process.env["VARIABLE"]`
- `import.meta.env.VARIABLE`
- Destructuring, such as `const { API_URL } = process.env`
- Optional chaining
- TypeScript assertions and non-null assertions

### Scanner Capabilities

- Detects environment variables referenced in source files.
- Identifies variables missing from configuration.
- Identifies configured variables not referenced in scanned files.
- Reports file and line information where available.
- Handles dynamic or unresolved references without guessing their values.

## 12. Installation and Setup

### Prerequisites

- Node.js 22.12 or later.
- MongoDB Atlas cluster or local MongoDB instance.
- Git.
- npm.

### Step 1: Clone the Repository

```bash
git clone https://github.com/Anushka-bankar/EnvDrift.git
cd EnvDrift
```

### Step 2: Install Dependencies

```bash
npm run install:all
```

### Step 3: Configure Environment Variables

Create the backend environment file:

```bash
cp server/.env.example server/.env
```

On Windows PowerShell, you can use:

```powershell
Copy-Item server/.env.example server/.env
```

Update the required values in `server/.env`:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_secret
CLIENT_ORIGIN=http://localhost:5173
```

Generate a secure random JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### MongoDB Atlas Setup

1. Create a MongoDB Atlas cluster.
2. Create a database user under Database Access.
3. Configure Network Access to allow your development IP address.
4. Select Connect and choose Drivers.
5. Copy the connection string.
6. Add the database name to the connection string.

Never commit `.env` files or expose database credentials.

### Step 4: Run the Application

Open two terminals from the project root.

**Terminal 1 – Backend**

```bash
npm run server
```

The backend API runs at:

`http://localhost:5000`

**Terminal 2 – Frontend**

```bash
npm run client
```

The Vite frontend runs at:

`http://localhost:5173`

Open the frontend in your browser, register an account, create a project and configure its environments.

You can also try the sample configuration files available in the `samples/` directory.

### Production Build

```bash
npm run build
```

For production deployment, configure the appropriate environment variables, frontend API URL, allowed client origin and secure cookie settings.

Use HTTPS for production deployments.

## 13. Testing and Verification

The application was tested using separate backend and frontend test suites.

### Backend Tests

From the project root:

```bash
cd server
```

The backend tests use `mongodb-memory-server` and were verified with MongoDB binary version `7.0.14`.

**macOS/Linux:**

```bash
MONGOMS_VERSION=7.0.14 npm test
```

**Windows PowerShell:**

```powershell
$env:MONGOMS_VERSION="7.0.14"; npm test
```

### Frontend Tests

From the project root, in another terminal:

```bash
cd client
npm test
```

### Verified Test Results

| Test Suite | Test Files | Tests | Result |
|---|---:|---:|---|
| Backend | 9 | 87 | Passed |
| Frontend | 4 | 21 | Passed |
| **Total** | **13** | **108** | **Passed** |

The frontend production build was also completed successfully during verification.

### Areas Covered

**Backend:**

- Authentication and password hashing.
- Cookie configuration and validation.
- Project and environment operations.
- User ownership and data isolation.
- Configuration parsing.
- Upload validation.
- Comparison engine and project rules.
- Readiness scoring.
- Source scanner analysis.
- Comparison history and report export.
- Dashboard aggregation.
- Protection against storing or returning raw secrets.

**Frontend:**

- Form validation.
- Protected routes.
- Loading, error and empty states.
- Upload validation.
- Report rendering.

## 14. Security Considerations

Security was considered throughout the application.

- Passwords are hashed using bcrypt.
- JWT-based sessions use HTTP-only cookies.
- Cookie security settings are configured for the environment.
- Helmet is used for security-related HTTP headers.
- CORS is configured with credentials and an allowed-origin policy.
- Rate limiting is applied to authentication endpoints.
- Zod is used for request validation.
- ObjectId and upload validation are applied where required.
- File uploads use Multer memory storage.
- Uploaded configuration and source files are parsed, not executed.
- Raw configuration values are not retained in the configuration metadata.
- Configuration comparison uses keyed fingerprints and derived metadata.
- User ownership is enforced in database queries.
- Other users' resources are not exposed through normal resource lookups.
- Generic server errors are returned instead of exposing stack traces.

## 15. Known Limitations

- EnvDrift audits configuration but cannot guarantee a successful deployment.
- Configuration values are compared using fingerprints, so the application identifies differences without displaying the original values.
- Source scanning is static analysis and cannot follow every alias, dynamic key, build-time replacement or configuration loader.
- An unused-variable result applies only to the files included in the scan.
- Multi-line quoted `.env` values are not supported.
- Duplicate keys in JSON cannot be detected after standard JSON parsing.
- Secret detection uses heuristics based on variable names and URL credentials.
- Sessions do not currently use a server-side revocation list.
- PDF report layout may need further refinement, particularly spacing and page-break handling.
- The password-change flow (`PUT /api/auth/password`) was not manually tested.

## 16. Future Improvements

Potential future enhancements include:

- GitHub repository scanning through a read-only integration.
- CI/CD integration with a command-line audit tool.
- Shared team projects and role-based access.
- Support for multi-line `.env` values.
- Python and Go source scanning.
- Secret-manager integrations.
- Email and Slack notifications for configuration drift.
- Framework-specific rule templates.
- Refresh-token rotation and session revocation.

## 17. AI-Assisted Development Using Code0

Code0 (shown as CodeZero in the VS Code interface) was used as a development assistant during the development and review of EnvDrift.

I manually supplied relevant source-code snippets for analysis, reviewed the suggestions and independently checked the implementation where possible.

The following table documents the actual activities performed.

| # | What I asked Code0 to do | What it produced / how it helped | What I independently verified | Final outcome |
|---|---|---|---|---|
| 1 | Review `server/controllers/comparison.controller.js`. | Explained the controller's responsibilities, comparison flow, report creation and potential edge cases. | Reviewed the analysis against the controller code. Not every suggested concern was independently verified. | Improved understanding of the comparison controller and identified areas for further review. |
| 2 | Review `server/routes/index.js` for authentication, validation and route protection. | Explained route organisation, authentication middleware, rate limiting and validation considerations. | Read the route definitions and confirmed that routes after `router.use(requireAuth)` are protected and registration/login use rate limiting. | Confirmed the API routing structure and identified areas for further inspection. |
| 3 | Review the React Dashboard component. | Explained the dashboard data-fetching flow and identified a possible runtime issue with unexpected readiness keys. | Inspected the component, including its API call and loading, error and empty states. | Identified a defensive-rendering improvement for the readiness chart. |
| 4 | Suggest a minimal fix for unexpected readiness keys in the Dashboard chart. | Suggested optional chaining and fallback values for chart labels and colours. | Reviewed the suggested code, applied the change, checked that the Dashboard rendered and ran the frontend test suite (21 tests across 4 files). | Applied fallback values to make the chart mapping more defensive. |

### Example of a Code0-Assisted Improvement

The Dashboard readiness chart originally accessed status metadata directly. An unexpected readiness key could result in an undefined property access.

The suggested improvement used optional chaining and fallback values:

```javascript
const pie = Object.entries(readiness)
  .map(([k, v]) => ({
    name: statusMeta[k]?.label ?? k,
    value: v,
    color: statusMeta[k]?.color ?? '#94a3b8',
  }))
  .filter((d) => d.value > 0);
```

This preserves existing labels and colours for known statuses while providing fallback values for unexpected keys.

**Responsible AI usage:** Code0 assisted with code analysis and suggestions. I reviewed the suggestions, made implementation decisions and remained responsible for understanding and verifying the final application.

---

**Project:** EnvDrift – Smart Deployment Readiness Auditor  
**Repository:** https://github.com/Anushka-bankar/EnvDrift
