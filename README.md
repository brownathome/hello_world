# hello_world

A skeleton Hello World app for a Bluehost server: a page with a text box that shows "Hello World". Logged-in users can change the text, which is stored in a Postgres table, so the box always shows the current value.

- **Anyone** can view the page and the current text (read-only box).
- **Logged-in users** can edit and save it.
- Passwords are hashed with scrypt; logins use server-side sessions stored in Postgres, with CSRF tokens on every form.

Stack: Node.js (20.12+), Express 5, PostgreSQL, `express-session` + `connect-pg-simple`.

## Run it locally

You need Node 20.12+ and a Postgres database.

```sh
npm install
cp .env.example .env   # edit DATABASE_URL and SESSION_SECRET
npm start              # http://127.0.0.1:3000
```

On startup the app creates its tables and, if there are no users yet, a default user **`admin`** with password **`changeme`**. The first login with it must choose a new password before anything can be edited. To start with your own password instead, set `DEFAULT_ADMIN_PASSWORD` (and optionally `DEFAULT_ADMIN_USERNAME`) before the first start. Add more users or reset a password with `npm run create-user -- <name>`.

## Layout

| Path | What it is |
| --- | --- |
| `src/server.js` | Routes: `/`, `/login`, `/logout`, `/text`, `/change-password`, `/healthz` |
| `src/views.js` | HTML for the pages |
| `src/passwords.js` | Password hashing |
| `sql/schema.sql` | Tables: `users`, `site_text` (one row), `session` |
| `src/setup.js` | Creates tables and the default user on startup |
| `scripts/` | `migrate` and `create-user` commands |
| `deploy/` | systemd unit and nginx site for the server |
| `DEPLOY.md` | Step-by-step server setup |

## Deploying

See [DEPLOY.md](DEPLOY.md). Nothing has been deployed yet.

## Bluehost connection test

Add these repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `BLUEHOST_HOST` | Server hostname or IP |
| `BLUEHOST_USER` | SSH username |
| `BLUEHOST_PORT` | SSH port (optional, defaults to 22) |
| `BLUEHOST_SSH_KEY` | Private key whose public half is authorized on the server |

Then run **Bluehost connection test (read-only)** from the Actions tab.
