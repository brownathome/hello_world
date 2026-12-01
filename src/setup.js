// Runs at startup: creates the tables (safe to re-run) and, if there are no
// users yet, creates a default user from DEFAULT_ADMIN_USERNAME / DEFAULT_ADMIN_PASSWORD.
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./db');
const { hashPassword } = require('./passwords');

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  await pool.query(sql);
}

async function ensureDefaultUser() {
  const { rows } = await pool.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
  if (rows[0].has_users) return; // never touches existing accounts

  const username = (process.env.DEFAULT_ADMIN_USERNAME || 'admin').trim();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || '';
  if (!password) {
    console.warn('No users exist yet. Set DEFAULT_ADMIN_PASSWORD (and optionally ' +
      'DEFAULT_ADMIN_USERNAME) and restart to create the first user.');
    return;
  }
  if (password.length < 10) {
    console.warn('DEFAULT_ADMIN_PASSWORD must be at least 10 characters. No user was created.');
    return;
  }

  await pool.query(
    `INSERT INTO users (username, password_hash)
     SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM users)
     ON CONFLICT (username) DO NOTHING`,
    [username, await hashPassword(password)]);
  console.log(`Created default user "${username}". You can now remove DEFAULT_ADMIN_PASSWORD from the environment.`);
}

module.exports = { migrate, ensureDefaultUser };
