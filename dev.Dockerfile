FROM node:22.18-alpine3.21 AS node-base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
RUN corepack prepare pnpm@10.18.3 --activate

FROM node-base AS node-build
WORKDIR /usr/src/app
COPY pnpm-workspace.yaml pnpm-lock.yaml .
COPY lee-backend/package.json lee-backend/
COPY lee-extension/package.json lee-extension/
COPY lee-admin-frontend/package.json lee-admin-frontend/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM node-build AS backend
COPY . .
ARG PORT=4000
ENV PORT=$PORT
EXPOSE $PORT
CMD [ "pnpm", "run", "--filter=lee-backend", "start:dev" ]

FROM node-build AS extension
# TODO: add a stage to create crx from zip
COPY . .

CMD ["pnpm", "run", "--filter=lee-extension", "dev"]


FROM node-build AS admin-frontend
COPY . .

CMD ["pnpm", "run", "--filter=lee-admin-frontend", "dev"]


FROM ghcr.io/astral-sh/uv:alpine3.23 AS python-base

FROM python-base AS python-build
WORKDIR /usr/src/app
COPY uv.lock pyproject.toml .python-version .
COPY lee-shared/pyproject.toml lee-shared/
COPY lee-backend-v2/pyproject.toml lee-backend-v2/
COPY lee-admin-backend/pyproject.toml lee-admin-backend/

RUN uv sync --locked --all-packages --no-install-workspace
COPY . .
RUN uv sync --locked --all-packages

FROM python-build AS backend-v2
CMD ["uv", "--directory", "lee-backend-v2", "run", "--no-sync", "fastapi", "dev", "--host", "0.0.0.0", "lee_backend_v2/main.py"]

FROM python-build AS admin-backend
CMD ["uv", "--directory", "lee-admin-backend", "run", "--no-sync", "fastapi", "dev", "--host", "0.0.0.0", "lee_admin_backend/main.py"]
