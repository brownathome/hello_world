// Creates the tables (safe to re-run): npm run migrate
// The app also does this itself on startup.
const { pool } = require('../src/db');
const { migrate } = require('../src/setup');

(async () => {
  await migrate();
  console.log('Database schema is up to date.');
  await pool.end();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
