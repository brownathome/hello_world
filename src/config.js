const fs = require('node:fs');
const path = require('node:path');

// Load a .env file from the project root if there is one (handy for local dev).
// In production, systemd passes the same variables via EnvironmentFile.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable ${name}. See .env.example.`);
    process.exit(1);
  }
  return value;
}

module.exports = {
  databaseUrl: () => required('DATABASE_URL'),
  sessionSecret: () => required('SESSION_SECRET'),
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1',
  // Set COOKIE_SECURE=true once the site is served over HTTPS.
  cookieSecure: process.env.COOKIE_SECURE === 'true',
};
