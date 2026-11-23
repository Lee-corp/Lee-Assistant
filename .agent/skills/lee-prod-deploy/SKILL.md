---
name: lee-prod-deploy
description: >-
  Runbook for manually deploying Lee-Assistant backend/migrations to the AWS EC2 instance
  (connected to AWS RDS) and building production Chrome extension .zip/.crx artifacts.
  Use whenever the user asks to deploy to EC2/prod, run prod Alembic migrations, check prod
  .env/RDS state, or generate the prod Chrome extension ZIP/CRX.
---

# Lee-Assistant Manual Production Deploy Skill

Use this workflow instead of CI (`release.yml`) whenever deploying `Lee-Assistant` to production or building production extension packages.

## 1. EC2 SSH & Environment Facts

- **EC2 host:** `ec2-user@ec2-13-62-159-94.eu-north-1.compute.amazonaws.com`
- **Repo path on EC2:** `~/Lee-Assistant`
- **SSH private key (on Windows):** `..\env\id_ed25519` relative to workspace root (`aws_linux_small.pem` is not present; `id_ed25519` is the working key).
  - On Windows, copy `..\env\id_ed25519` to a temp/scratch file and restrict ACL with `icacls <path> /inheritance:r /grant:r "${env:USERNAME}:R"` before passing `-i` to `ssh`.
  - When piping shell scripts from PowerShell to `ssh ... "tr -d '\r' | sh -s"`, strip `\r` on both sides so CRLF never breaks shell commands.
- **Compose CLI on EC2:** `docker-compose` (`v2.39.2`). `docker compose` is not installed.
- **Production DB:** AWS RDS (`DB_HOST=lee-database-instance.cf8c4o028uce.eu-north-1.rds.amazonaws.com`, `DB_PORT=5432`, `DB_NAME=lee_db`, `PGSSLMODE=require`, `DB_SSL=true`).
  - `~/Lee-Assistant/.env` is read by `docker-compose.yml` (`env_file`).
  - `~/Lee-Assistant/lee-backend-v2/.env` is read by Pydantic Settings when running `uv --directory lee-backend-v2 run ...` on the host. Always keep `DB_*` and `TOKEN_ENCRYPTION_KEY` present in **both** files.

## 2. Critical Constraints (Do Not Break EC2)

1. **Never run `docker-compose up --build -d` for all services at once.**
   - EC2 only has **`1.9 GiB` RAM and `0 B` swap**. Parallel builds (Node/NestJS + Vite + Python wheels) can OOM and freeze SSH/HTTP.
   - Inspect `git diff HEAD..origin/main --stat`, `free -h`, and `df -h /` first, then build and recreate **only changed services one at a time** (`docker-compose build <svc> && docker-compose up -d --no-deps <svc>`).
2. **Never run Alembic inside `lee_backend_v2_container`.**
   - Production `Dockerfile` (`backend-v2` target) only installs `.whl` packages and omits `lee-backend-v2/alembic/` and `alembic.ini`.
   - Always run Alembic on the **EC2 host**:
     `cd ~/Lee-Assistant && uv --directory lee-backend-v2 run alembic upgrade head`
3. **`TOKEN_ENCRYPTION_KEY` is required for Gmail OAuth.**
   - `lee_shared/core/crypto.py` uses Fernet to encrypt/decrypt Gmail refresh tokens. Ensure a valid `Fernet.generate_key()` value is in `~/Lee-Assistant/.env` (and `lee-backend-v2/.env`).
4. **`(unhealthy)` status in `docker ps`:**
   - `lee_backend_v2_container` reports `(unhealthy)` because `docker-compose.yml` runs `curl -f http://localhost:8000/` and `uv:alpine3.23` has no `curl`. Check real health via `http://localhost:8000/v2/health` and `https://api.lee-agent.com/v2/health`.
5. **Respect stopped admin containers unless asked:**
   - `lee_admin_backend_container` and `lee_admin_frontend_container` may be intentionally stopped on EC2 (`free -h` / RAM headroom). Only rebuild/start them if needed or requested.

## 3. EC2 Deployment Checklist

1. **Preflight on EC2:**
   - Check `free -h`, `df -h /`, `docker ps`, `git status -s`, and `git diff HEAD..origin/main --stat`.
   - If disk is tight (`>80%`), run `docker system prune -f` before building.
2. **Pull & Migrate:**
   - `cd ~/Lee-Assistant && git pull origin main`
   - `uv --directory lee-backend-v2 run alembic upgrade head`
   - `uv --directory lee-backend-v2 run alembic current`
3. **Verify `.env` & Secrets:**
   - Confirm `DB_HOST` points to RDS and `TOKEN_ENCRYPTION_KEY` is set in `.env` (never print secret values).
   - Confirm `secrets/google_oauth_credentials.json` includes `https://api.lee-agent.com/v2/auth/google/callback`.
4. **Sequential Service Rebuild & Recreate:**
   - Only rebuild services with actual code changes (e.g. `lee_backend_v2`, `lee_shared` dependents):
     `docker-compose build lee_backend_v2 && docker-compose up -d --no-deps lee_backend_v2`
   - Wait for `Application startup complete` in `docker logs --tail=30 lee_backend_v2_container` (~10–20s).
5. **Verify Live:**
   - Inside `lee_backend_v2_container`: verify `is_crypto_configured()` is `True` and `s.db.host` is RDS.
   - HTTP checks: `curl -fsS http://localhost:8000/v2/health` (EC2) and `https://api.lee-agent.com/v2/health` + `/v2/openapi.json` (external).

## 4. Production Chrome Extension Packaging (`.zip` & `.crx`)

- Inputs in `..\env\`: `.env.prod` and `chrome-mv3-prod.pem`.
- **Critical env override:** Local `lee_extension` container (`docker-compose.dev.yml`) pre-exports dev vars from `lee-extension/.env` (`http://localhost:8000`, `http://localhost:8001`), which `dotenv` does **not** overwrite during `plasmo build --env=.env.prod`.
- Always copy `..\env\chrome-mv3-prod.pem` → `lee-extension/build/chrome-mv3-prod.pem` and `..\env\.env.prod` → `lee-extension/.env.prod`, copy `.env.prod` into `lee_extension` container, clear `build/chrome-mv3-prod*`, source `.env.prod` with `set -a; . ./.env.prod; set +a`, set `export PLASMO_PUBLIC_API_V2_URL="$PLASMO_PUBLIC_API_URL"`, `unset PLASMO_PUBLIC_SF_CLIENT_ID`, then run `npm run build:prod && npm run package && npm run package:crx` and copy outputs to `build/lee-extension.crx` and `build/lee-extension.zip`.
- Always verify `build/chrome-mv3-prod/manifest.json` (`version`, `host_permissions`, `key`) and built `*.js` files contain `https://api.lee-agent.com` and zero `localhost:8000` / `localhost:8001` references.
- Note: `..\env\.env.prod` sets `CRX_ID`, while `package.json` reads `$CRX_KEY` (falling back to `.env`). Also note `chrome-mv3-prod-public.pem` (`mcbkiebfcdmmjpagdhcgdlfdahjaahif`) differs from `chrome-mv3-prod.pem` (`jgjmcoopdagegeicfimjkafjlmcahlfj`).

See [DEPLOY.md](../../DEPLOY.md) for the full copy-paste commands.
