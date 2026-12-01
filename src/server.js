const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);

const config = require('./config');
const { pool } = require('./db');
const { hashPassword, verifyPassword, burnTime } = require('./passwords');
const views = require('./views');
const { migrate, ensureDefaultUser, BUILT_IN_PASSWORD } = require('./setup');

const MAX_TEXT_LENGTH = 500;
const MIN_PASSWORD_LENGTH = 10;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback'); // only trusts X-Forwarded-For from a proxy on this machine, if one is added later

app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  name: 'hw.sid',
  secret: config.sessionSecret(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
}));

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  });
  next();
});

// CSRF: a random token per session, required on every POST.
function csrfToken(req) {
  req.session.csrf ??= crypto.randomBytes(24).toString('base64url');
  return req.session.csrf;
}
function checkCsrf(req, res, next) {
  const sent = Buffer.from(String(req.body?._csrf ?? ''));
  const expected = Buffer.from(String(req.session.csrf ?? ''));
  if (expected.length === 0 || sent.length !== expected.length || !crypto.timingSafeEqual(sent, expected)) {
    return res.status(403).send('Form expired. Go back, reload the page and try again.');
  }
  next();
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

// A user still on the built-in password can only reach the change-password page and log out.
app.use((req, res, next) => {
  const allowed = ['/change-password', '/logout', '/healthz'];
  if (req.session.user?.mustChangePassword && !allowed.includes(req.path)) {
    return res.redirect('/change-password');
  }
  next();
});

// Simple in-memory brake on password guessing: 10 failures per IP per 15 minutes.
const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
function tooManyFailures(ip) {
  const entry = failures.get(ip);
  if (!entry || Date.now() - entry.first > WINDOW_MS) return false;
  return entry.count >= 10;
}
function recordFailure(ip) {
  const entry = failures.get(ip);
  if (!entry || Date.now() - entry.first > WINDOW_MS) failures.set(ip, { first: Date.now(), count: 1 });
  else entry.count += 1;
}

app.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT content, updated_at FROM site_text WHERE id = 1');
  const message = req.session.flash;
  delete req.session.flash;
  res.send(views.homePage({
    text: rows[0]?.content ?? 'Hello World',
    updatedAt: rows[0]?.updated_at,
    user: req.session.user,
    csrfToken: req.session.user ? csrfToken(req) : null,
    message,
  }));
});

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.send(views.loginPage({ csrfToken: csrfToken(req) }));
});

app.post('/login', checkCsrf, async (req, res) => {
  const username = String(req.body.username ?? '').trim();
  const password = String(req.body.password ?? '');
  const fail = (status, error) =>
    res.status(status).send(views.loginPage({ csrfToken: csrfToken(req), error, username }));

  if (tooManyFailures(req.ip)) return fail(429, 'Too many failed attempts. Try again in 15 minutes.');

  const { rows } = await pool.query(
    'SELECT id, username, password_hash, must_change_password FROM users WHERE username = $1', [username]);
  const user = rows[0];
  const ok = user ? await verifyPassword(password, user.password_hash) : (await burnTime(password), false);
  if (!ok) {
    recordFailure(req.ip);
    return fail(401, 'Wrong username or password.');
  }

  // New session id on login, so an old cookie can't be reused.
  req.session.regenerate((err) => {
    if (err) return res.status(500).send('Could not start session.');
    req.session.user = { id: user.id, username: user.username, mustChangePassword: user.must_change_password };
    res.redirect(user.must_change_password ? '/change-password' : '/');
  });
});

app.get('/change-password', requireLogin, (req, res) => {
  res.send(views.changePasswordPage({
    csrfToken: csrfToken(req),
    forced: req.session.user.mustChangePassword,
  }));
});

app.post('/change-password', requireLogin, checkCsrf, async (req, res) => {
  const current = String(req.body.current ?? '');
  const next = String(req.body.password ?? '');
  const confirm = String(req.body.confirm ?? '');
  const forced = req.session.user.mustChangePassword;
  const fail = (error) =>
    res.status(400).send(views.changePasswordPage({ csrfToken: csrfToken(req), forced, error }));

  const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.session.user.id]);
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return fail('Current password is wrong.');
  if (next.length < MIN_PASSWORD_LENGTH) return fail(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (next !== confirm) return fail('New passwords did not match.');
  if (next === current || next === BUILT_IN_PASSWORD) return fail('Choose a different password.');

  await pool.query(
    'UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2',
    [await hashPassword(next), req.session.user.id]);
  // Log out this user's other sessions, then keep this one going.
  await pool.query(
    `DELETE FROM "session" WHERE sid <> $1 AND (sess->'user'->>'id')::int = $2`,
    [req.sessionID, req.session.user.id]);
  req.session.user.mustChangePassword = false;
  req.session.flash = { type: 'ok', text: 'Password changed.' };
  res.redirect('/');
});

app.post('/logout', checkCsrf, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('hw.sid');
    res.redirect('/');
  });
});

app.post('/text', requireLogin, checkCsrf, async (req, res) => {
  const content = String(req.body.content ?? '').trim();
  if (!content || content.length > MAX_TEXT_LENGTH) {
    req.session.flash = { type: 'err', text: `Text must be 1 to ${MAX_TEXT_LENGTH} characters.` };
    return res.redirect('/');
  }
  await pool.query(
    `INSERT INTO site_text (id, content, updated_at, updated_by) VALUES (1, $1, now(), $2)
     ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content,
       updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by`,
    [content, req.session.user.id]);
  req.session.flash = { type: 'ok', text: 'Saved.' };
  res.redirect('/');
});

app.get('/healthz', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.type('text').send('ok');
  } catch {
    res.status(503).type('text').send('database unavailable');
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Something went wrong.');
});

(async () => {
  await migrate();
  await ensureDefaultUser();
  app.listen(config.port, config.host, () => {
    console.log(`Hello World app listening on http://${config.host}:${config.port}`);
  });
})().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
