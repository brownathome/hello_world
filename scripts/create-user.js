// Create a user, or reset an existing user's password.
//   npm run create-user -- <username>
// Prompts for the password (hidden). For scripts, set NEW_USER_PASSWORD instead.
const readline = require('node:readline');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/passwords');

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.startsWith(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

(async () => {
  const username = (process.argv[2] || '').trim();
  if (!username) {
    console.error('Usage: npm run create-user -- <username>');
    process.exit(1);
  }

  let password = process.env.NEW_USER_PASSWORD;
  if (!password) {
    password = await askHidden('Password: ');
    const again = await askHidden('Repeat password: ');
    if (password !== again) {
      console.error('Passwords did not match.');
      process.exit(1);
    }
  }
  if (password.length < 10) {
    console.error('Use a password of at least 10 characters.');
    process.exit(1);
  }

  const hash = await hashPassword(password);
  const { rows } = await pool.query(
    `INSERT INTO users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, must_change_password = false
     RETURNING (xmax = 0) AS created`,
    [username, hash]);
  console.log(rows[0].created ? `Created user "${username}".` : `Updated password for "${username}".`);
  await pool.end();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
