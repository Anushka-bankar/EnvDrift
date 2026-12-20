// Sample backend file for the Source Scanner demo.
const express = require('express');
const app = express();

const db = process.env.DATABASE_URL;
const secret = process.env.JWT_SECRET;
const stripeWebhook = process.env.STRIPE_WEBHOOK_SECRET;   // not in any config -> finding
const { PAYMENT_API_KEY, EMAIL_PROVIDER_KEY } = process.env;

if (process.env['REDIS_URL']) {                              // not in any config -> finding
  console.log('cache enabled');
}
const dynamic = process.env[process.argv[2]];                // dynamic access -> reported as unresolved

app.listen(process.env.PORT || 5000);
