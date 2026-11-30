// Creates the tables (safe to re-run): npm run migrate
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/db');

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Database schema is up to date.');
  await pool.end();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
