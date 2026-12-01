// Runs at startup: creates the tables (safe to re-run) and, if there are no
// users yet, creates a default user so you can log in without touching the server.
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./db');
const { hashPassword } = require('./passwords');

// Built-in first-login credentials. The user is forced to change the password
// on first login and can't edit anything until they do.
const BUILT_IN_USERNAME = 'admin';
const BUILT_IN_PASSWORD = 'changeme';

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  await pool.query(sql);
}

async function ensureDefaultUser() {
  const { rows } = await pool.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
  if (rows[0].has_users) return; // never touches existing accounts

  const username = (process.env.DEFAULT_ADMIN_USERNAME || BUILT_IN_USERNAME).trim();
  const fromEnv = process.env.DEFAULT_ADMIN_PASSWORD || '';
  if (fromEnv && fromEnv.length < 10) {
    console.warn('DEFAULT_ADMIN_PASSWORD must be at least 10 characters. No user was created.');
    return;
  }
  const password = fromEnv || BUILT_IN_PASSWORD;

  await pool.query(
    `INSERT INTO users (username, password_hash, must_change_password)
     SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM users)
     ON CONFLICT (username) DO NOTHING`,
    [username, await hashPassword(password), !fromEnv]);

  if (fromEnv) {
    console.log(`Created default user "${username}" with the password from DEFAULT_ADMIN_PASSWORD.`);
  } else {
    console.warn(`Created default user "${username}" with the built-in password "${BUILT_IN_PASSWORD}". ` +
      'Log in now: you will be asked to choose a new password before you can edit anything.');
  }
}

module.exports = { migrate, ensureDefaultUser, BUILT_IN_PASSWORD };
