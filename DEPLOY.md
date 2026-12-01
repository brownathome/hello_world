# Deploying to the Bluehost server

These are the steps for a later deploy. **Nothing here has been run on the server yet.** They assume a fresh Ubuntu server reached as `root` over SSH, with the Node app serving the site directly on port 9090: **http://50.6.192.58:9090/**.

This serves plain HTTP with no TLS, so logins and passwords travel unencrypted. That's fine for a skeleton; see "Adding HTTPS later" at the end before using real passwords.

## 1. Install packages

```sh
apt update
apt install -y nodejs npm postgresql git
node --version   # needs 20.12 or newer
```

If the distro's Node is older than 20.12, install Node 22 LTS from NodeSource instead.

## 2. Create the database

```sh
DBPASS=$(openssl rand -hex 24)
sudo -u postgres psql -c "CREATE USER hello_world PASSWORD '$DBPASS'"
sudo -u postgres psql -c "CREATE DATABASE hello_world OWNER hello_world"
echo "$DBPASS"   # goes into DATABASE_URL below
```

Postgres listens on localhost only by default. Leave it that way.

## 3. Put the code in place

```sh
useradd --system --home /opt/hello-world --shell /usr/sbin/nologin helloworld
git clone https://github.com/brownathome/hello_world.git /opt/hello-world
cd /opt/hello-world
npm ci --omit=dev
```

## 4. Environment variables

Create `/etc/hello-world/env` (readable by root only; systemd reads it before dropping privileges):

```sh
mkdir -p /etc/hello-world
cat > /etc/hello-world/env <<ENV
DATABASE_URL=postgres://hello_world:$DBPASS@localhost:5432/hello_world
SESSION_SECRET=$(openssl rand -hex 32)
PORT=9090
HOST=0.0.0.0
COOKIE_SECURE=false
ENV
chmod 600 /etc/hello-world/env
```

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `SESSION_SECRET` | Long random string that signs session cookies. Changing it logs everyone out. |
| `PORT`, `HOST` | Where the app listens. `0.0.0.0:9090` makes it reachable from the internet on port 9090. |
| `COOKIE_SECURE` | Set to `true` only once HTTPS is set up. |
| `DEFAULT_ADMIN_USERNAME` | Optional. Name of the default user (defaults to `admin`). |
| `DEFAULT_ADMIN_PASSWORD` | Optional. Sets the default user's password (10+ characters) instead of the built-in one. Used only on the first start, when there are no users yet. |

## 5. Tables and the default user

Nothing to run here. On startup the app creates its tables and, if there are no users yet, a default user:

- **Username:** `admin`
- **Password:** `changeme`

The first time you log in with these, the app makes you choose a new password (10+ characters) before you can edit anything. Do this right after the first start: until then, anyone who can reach the site could log in with the built-in password. If you'd rather never have that window, set `DEFAULT_ADMIN_PASSWORD` in step 4 instead.

Any logged-in user can change their password later from the **Change password** link. To add more users or reset a password from the server:

```sh
cd /opt/hello-world
set -a; . /etc/hello-world/env; set +a
npm run create-user -- someone   # prompts for a password
```

## 6. Run the app with systemd

```sh
cp deploy/hello-world.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hello-world
systemctl status hello-world
curl http://127.0.0.1:9090/healthz   # prints "ok"
journalctl -u hello-world | grep 'default user'   # confirms the default user was created
```

Logs: `journalctl -u hello-world -f`

## 7. Open port 9090

If the `ufw` firewall is on (`ufw status`), allow the port, and make sure SSH stays allowed:

```sh
ufw allow 9090/tcp
```

If Bluehost has a firewall in its control panel for this server, allow inbound TCP 9090 there too.

The site is now at **http://50.6.192.58:9090/**. Log in right away as `admin` / `changeme` and choose a new password (step 5).

## Adding HTTPS later

Once a domain points at the server, put nginx in front with a Let's Encrypt certificate: set `HOST=127.0.0.1` so the app is only reachable through nginx, proxy nginx on 443 to `127.0.0.1:9090`, run `certbot --nginx -d your-domain`, then set `COOKIE_SECURE=true` and restart the app.

## Updating later

```sh
cd /opt/hello-world
git pull
npm ci --omit=dev
systemctl restart hello-world   # applies any schema changes on startup
```
