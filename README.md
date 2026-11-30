# hello_world

A skeleton Hello World app, deployed to a Bluehost server through GitHub Actions.

## Setup

Add these repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `BLUEHOST_HOST` | Server hostname or IP |
| `BLUEHOST_USER` | SSH username |
| `BLUEHOST_PORT` | SSH port (optional, defaults to 22) |
| `BLUEHOST_SSH_KEY` | Private key whose public half is authorized on the server |

Then run **Bluehost connection test (read-only)** from the Actions tab.
