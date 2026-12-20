# Demo data

Fake files for demonstrating EnvDrift. Nothing here is a real credential.

1. Create a project, then upload `.env.development`, `.env.staging`, `.env.production` to the matching environments.
2. Compare **Development → Production**: expect a critical/high-severity report
   (NODE_ENV=development, DEBUG=true, wildcard CORS, http:// API, placeholder PAYMENT_API_KEY, missing JWT_SECRET).
3. Compare **Development → Staging**: expect a near-clean report; DATABASE_URL, API_URL etc. differ but are not penalised.
4. Open the **Source scanner**, pick the Staging environment, upload `src/server.js` and `src/client.tsx`
   and attach to the Staging report: STRIPE_WEBHOOK_SECRET, REDIS_URL and VITE_API_URL are flagged with line numbers,
   and `process.env[process.argv[2]]` is listed as an unresolved dynamic access.
