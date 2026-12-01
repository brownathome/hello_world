# Deploying to the Bluehost server

These are the steps for a later deploy. **Nothing here has been run on the server yet.** They assume a fresh Ubuntu server reached as `root` over SSH, with the app served by nginx on port 80 and the Node app listening only on `127.0.0.1:3000`.

## 1. Install packages

```sh
apt update
apt install -y nodejs npm postgresql nginx git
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
PORT=3000
HOST=127.0.0.1
COOKIE_SECURE=false
DEFAULT_ADMIN_USERNAME=admin
DEFAULT_ADMIN_PASSWORD=
ENV
chmod 600 /etc/hello-world/env
nano /etc/hello-world/env   # type your own password after DEFAULT_ADMIN_PASSWORD=
```

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `SESSION_SECRET` | Long random string that signs session cookies. Changing it logs everyone out. |
| `PORT`, `HOST` | Where the app listens. Keep `127.0.0.1` so only nginx can reach it. |
| `COOKIE_SECURE` | Set to `true` once HTTPS is set up (step 8). |
| `DEFAULT_ADMIN_USERNAME` | Name of the default user (defaults to `admin`). |
| `DEFAULT_ADMIN_PASSWORD` | The default user's password, which you choose (10+ characters). Used only on the first start, when there are no users yet. |

## 5. Tables and the default user

Nothing to run here: on startup the app creates its tables and, if there are no users yet, creates the default user from `DEFAULT_ADMIN_USERNAME` and `DEFAULT_ADMIN_PASSWORD`. Once you've logged in the first time (step 6), delete the `DEFAULT_ADMIN_PASSWORD=` value from `/etc/hello-world/env`. Changing it later does nothing to an existing user.

To add more users or reset a password later:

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
curl http://127.0.0.1:3000/healthz   # prints "ok"
journalctl -u hello-world | grep 'default user'   # confirms the default user was created
```

Logs: `journalctl -u hello-world -f`

## 7. Put nginx in front

```sh
cp deploy/nginx-hello-world.conf /etc/nginx/sites-available/hello-world
ln -s /etc/nginx/sites-available/hello-world /etc/nginx/sites-enabled/hello-world
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

If a firewall is on: `ufw allow 'Nginx Full'` (and make sure SSH stays allowed).

The site is now at `http://50.6.192.58/`.

## 8. HTTPS (once a domain points at the server)

```sh
apt install -y certbot python3-certbot-nginx
# set server_name in /etc/nginx/sites-available/hello-world to your domain first
certbot --nginx -d example.com
sed -i 's/^COOKIE_SECURE=.*/COOKIE_SECURE=true/' /etc/hello-world/env
systemctl restart hello-world
```

Until HTTPS is on, passwords travel unencrypted. Use a throwaway password for testing on the bare IP.

## Updating later

```sh
cd /opt/hello-world
git pull
npm ci --omit=dev
systemctl restart hello-world   # applies any schema changes on startup
```
