# Lee-Assistant Manual Production Deployment Guide

Manual production deploy & Chrome extension packaging runbook (avoiding GitHub CI `release.yml`, which has been unreliable).

---

## 1. AWS EC2 Backend & Migration Deploy

### Host & SSH Access
- **Host:** `ec2-user@ec2-13-62-159-94.eu-north-1.compute.amazonaws.com`
- **Repo on EC2:** `~/Lee-Assistant`
- **Compose CLI on EC2:** `docker-compose` (`v2.39.2`; `docker compose` plugin is not installed)
- **SSH Private Key (Windows):** `..\env\id_ed25519` (relative to repo root)

On Windows PowerShell, OpenSSH rejects keys with inherited permissions. Copy the key to a temporary location and restrict its ACL before connecting:
```powershell
Copy-Item ..\env\id_ed25519 "$env:TEMP\lee_ec2_key" -Force
icacls "$env:TEMP\lee_ec2_key" /inheritance:r /grant:r "${env:USERNAME}:R"
ssh -i "$env:TEMP\lee_ec2_key" ec2-user@ec2-13-62-159-94.eu-north-1.compute.amazonaws.com
```

### Critical EC2 & Database Constraints
1. **Low RAM (`1.9 GiB`, `0 B` swap):**
   - **Never** run `docker-compose up --build -d` across all services at once — parallel builds (Node/NestJS + Vite + Python) will OOM/hang the EC2 instance.
   - Always check `git diff HEAD..origin/main --stat`, `free -h`, and `df -h /` first, and **rebuild/recreate only changed services one at a time**.
2. **Database is AWS RDS (not local `postgres_container`):**
   - `DB_HOST=lee-database-instance.cf8c4o028uce.eu-north-1.rds.amazonaws.com`, `DB_PORT=5432`, `DB_NAME=lee_db`, `PGSSLMODE=require`, `DB_SSL=true`.
   - `~/Lee-Assistant/.env` feeds `docker-compose.yml` (`env_file`).
   - `~/Lee-Assistant/lee-backend-v2/.env` feeds host `uv --directory lee-backend-v2 run ...` commands (because Pydantic Settings reads `.env` from `cwd`). Keep both aligned (`DB_*`, `TOKEN_ENCRYPTION_KEY`, etc.).
3. **Run Alembic on the EC2 host (not inside the container):**
   - Production `Dockerfile` (`backend-v2` stage) installs built wheels only and does **not** copy `lee-backend-v2/alembic/` or `alembic.ini` into `lee_backend_v2_container`.
   - Running `alembic` inside `lee_backend_v2_container` fails with `No such file or directory`. Always run Alembic on the EC2 host.
4. **Required `.env` variables for Email Context / Gmail OAuth:**
   - `TOKEN_ENCRYPTION_KEY` must be a valid Fernet key (generated via `Fernet.generate_key()`). Without it, `/v2/auth/google/gmail/start` returns `503`.
   - `secrets/google_oauth_credentials.json` must include `https://api.lee-agent.com/v2/auth/google/callback` in `redirect_uris`.
5. **Healthcheck false-positive in `docker ps`:**
   - `lee_backend_v2_container` may show `(unhealthy)` in `docker ps` because `docker-compose.yml` checks `curl -f http://localhost:8000/`, and the `uv:alpine3.23` image lacks `curl`. Verify real health via `/v2/health`.

### Step-by-Step EC2 Deploy
```bash
cd ~/Lee-Assistant

# 1. Inspect resources and incoming changes before pulling
free -h
df -h /
git fetch origin main
git diff HEAD..origin/main --stat

# 2. Pull latest main
git pull origin main

# 3. Run Alembic migrations on the EC2 host (targets RDS via lee-backend-v2/.env)
uv --directory lee-backend-v2 run alembic upgrade head
uv --directory lee-backend-v2 run alembic current

# 4. Ensure TOKEN_ENCRYPTION_KEY exists in both .env files (do NOT overwrite if already set)
grep -q '^TOKEN_ENCRYPTION_KEY=' .env || echo "Missing TOKEN_ENCRYPTION_KEY in .env"

# 5. (Optional if disk < ~5 GB) Clean unused Docker artifacts before building
# docker system prune -f

# 6. Rebuild and recreate ONLY changed services sequentially
docker-compose build lee_backend_v2
docker-compose up -d --no-deps lee_backend_v2

# Wait ~10-15s for Uvicorn/FastAPI startup, then check logs:
docker logs --tail=30 lee_backend_v2_container

# Rebuild other services individually only if their source changed:
# docker-compose build lee_backend && docker-compose up -d --no-deps lee_backend
# docker-compose build lee_admin_backend && docker-compose up -d --no-deps lee_admin_backend
# docker-compose build lee_admin_frontend && docker-compose up -d --no-deps lee_admin_frontend
```

### Post-Deploy Verification
```bash
# On EC2
curl -fsS http://localhost:8000/v2/health
docker exec lee_backend_v2_container .venv/bin/python -c "
from lee_shared.core.config import load_settings
s = load_settings()
from lee_shared.core.crypto import is_crypto_configured
print('db_host:', s.db.host, 'crypto:', is_crypto_configured())
"
```
And externally:
```powershell
curl.exe -fsS https://api.lee-agent.com/v2/health
```

---

## 2. Production Chrome Extension Build (`.zip` & `.crx`)

Inputs live in `..\env\` (parent folder of the repo):
- `..\env\.env.prod` (`PLASMO_PUBLIC_API_URL`, `PLASMO_PUBLIC_API_STATIC_URL`, etc.)
- `..\env\chrome-mv3-prod.pem` (CRX3 signing key)

### Important Gotchas
- `docker-compose.dev.yml` injects `lee-extension/.env` (`http://localhost:8000`, `http://localhost:8001`) into the `lee_extension` container environment, and Plasmo/`dotenv` will **not** override already-exported OS env vars.
- You must explicitly export `.env.prod` values and set `PLASMO_PUBLIC_API_V2_URL="$PLASMO_PUBLIC_API_URL"` before running `plasmo build --env=.env.prod`.
- `..\env\.env.prod` defines `CRX_ID`, whereas `lee-extension/package.json` reads `$CRX_KEY` (which Plasmo loads from `lee-extension/.env` if absent in `.env.prod`). Verify `chrome-mv3-prod/manifest.json`'s `"key"` matches the intended key/ID before distributing `.crx` directly outside the Chrome Web Store.

### Build Steps (via local `lee_extension` container)
```powershell
Copy-Item ..\env\chrome-mv3-prod.pem lee-extension\build\chrome-mv3-prod.pem -Force
Copy-Item ..\env\.env.prod lee-extension\.env.prod -Force
docker compose -f docker-compose.dev.yml cp lee-extension/.env.prod lee_extension:/usr/src/app/lee-extension/.env.prod

(@'
set -e
cd /usr/src/app/lee-extension
sed -i 's/\r$//' ./.env.prod
rm -rf ./build/chrome-mv3-prod ./build/chrome-mv3-prod.zip ./build/chrome-mv3-prod.crx ./build/lee-extension.zip ./build/lee-extension.crx
set -a
. ./.env.prod
set +a
export PLASMO_PUBLIC_API_V2_URL="$PLASMO_PUBLIC_API_URL"
unset PLASMO_PUBLIC_SF_CLIENT_ID
npm run build:prod
npm run package
npm run package:crx
'@) -replace "`r","" | docker compose -f docker-compose.dev.yml exec -T lee_extension sh -s

Copy-Item lee-extension\build\chrome-mv3-prod.crx lee-extension\build\lee-extension.crx -Force
Copy-Item lee-extension\build\chrome-mv3-prod.zip lee-extension\build\lee-extension.zip -Force
```

### Verify Production Bundle
Check `lee-extension/build/chrome-mv3-prod/manifest.json` (`version`, `host_permissions` = `https://api.lee-agent.com/*` and `https://lee-agent.com/*`, `key`) and ensure no `localhost:8000` / `localhost:8001` URLs are present in `lee-extension/build/chrome-mv3-prod/*.js`.

