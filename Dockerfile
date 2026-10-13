FROM node:22.18-alpine3.21 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV CI=true
ENV PNPM_CONFIG_ONLY_BUILT_DEPENDENCIES_ALL=true
RUN corepack enable
RUN corepack use pnpm@9.15.5

FROM pandoc/latex:latest AS docs

WORKDIR /data

COPY privacy-policy.docx .

RUN pandoc privacy-policy.docx -o privacy-policy.pdf --pdf-engine=xelatex && \
    pandoc privacy-policy.docx -o privacy-policy.html


FROM base AS build
COPY . /usr/src/app
WORKDIR /usr/src/app
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm run -r build

FROM build AS backend-build

RUN pnpm deploy --filter=lee-backend --prod /prod/lee-backend
RUN cp -r lee-backend/dist /prod/lee-backend

FROM build AS extension-build

RUN pnpm run --filter=lee-extension build --target=chrome-mv3
RUN pnpm run --filter=lee-extension build --target=firefox-mv2

RUN mkdir -p /prod/lee-extension /prod/lee-extension/chrome /prod/lee-extension/firefox /prod/lee-extension/privacy-policy

ARG PLASMO_PUBLIC_API_STATIC_URL=https://lee-static.nabil-otsm.dev
ENV PLASMO_PUBLIC_API_STATIC_URL=$PLASMO_PUBLIC_API_STATIC_URL

# TODO: add pem file
RUN --mount=type=secret,id=pem_key,required=true \
  pnpx crx3 -o /prod/lee-extension/chrome/lee-extension.crx \
  --key=/run/secrets/pem_key \
  -z /prod/lee-extension/chrome/lee-extension.zip \
  --xml /prod/lee-extension/chrome/updates.xml \
  --crxURL $PLASMO_PUBLIC_API_STATIC_URL/chrome/lee-extension.crx \
  lee-extension/build/chrome-mv3-prod

# TODO: change the name
# TODO: activate when firefox is supported
# RUN --mount=type=secret,id=jwt_issuer,env=AMO_JWT_ISSUER,required=true \
#   --mount=type=secret,id=jwt_secret,env=AMO_JWT_SECRET,required=true \
#   npx web-ext sign \
#   --source-dir=lee-extension/build/firefox-mv2-prod \
#   --api-key=$AMO_JWT_ISSUER \
#   --api-secret=$AMO_JWT_SECRET \
#   --artifacts-dir=/prod/lee-extension/firefox \
#   --channel=unlisted

# Copying docs & landing page
COPY --from=docs /data /prod/lee-extension/privacy-policy
COPY landing.html /prod/lee-extension/index.html
COPY lee-extension/assets/icon.png /prod/lee-extension/

FROM base AS backend
COPY --from=backend-build /prod/lee-backend /prod/lee-backend
WORKDIR /prod/lee-backend
ARG PORT=4000
ENV PORT=$PORT
EXPOSE $PORT
CMD [ "pnpm", "start:prod" ]

FROM base AS extension
COPY --from=extension-build /prod/lee-extension /prod/lee-extension
WORKDIR /prod/lee-extension
CMD ["pnpx", "http-server", "--cors", "-o", "."]

# Python services
FROM ghcr.io/astral-sh/uv:alpine3.23 AS python-base-prod
COPY .python-version .

FROM python-base-prod AS python-build-prod
WORKDIR /usr/src/app
COPY uv.lock pyproject.toml .
COPY lee-shared/ lee-shared/
COPY lee-backend-v2/ lee-backend-v2/
COPY lee-admin-backend/ lee-admin-backend/
RUN uv build lee-shared --wheel --out-dir /dist && \
    uv build lee-backend-v2 --wheel --out-dir /dist && \
    uv build lee-admin-backend --wheel --out-dir /dist

FROM python-base-prod AS backend-v2
COPY --from=python-build-prod /dist/lee_shared-*.whl /dist/lee_backend_v2-*.whl /tmp/
RUN uv venv && uv pip install /tmp/*.whl && rm /tmp/*.whl
CMD ["uv", "run", "uvicorn", "lee_backend_v2.main:app", "--host", "0.0.0.0", "--port", "8000"]

FROM python-base-prod AS admin-backend
COPY --from=python-build-prod /dist/lee_shared-*.whl /dist/lee_admin_backend-*.whl /tmp/
RUN uv venv && uv pip install /tmp/*.whl && rm /tmp/*.whl
CMD ["uv", "run", "uvicorn", "lee_admin_backend.main:app", "--host", "0.0.0.0", "--port", "8000"]

# Admin frontend
FROM build AS admin-frontend-build
RUN pnpm deploy --filter=lee-admin-frontend --prod /prod/lee-admin-frontend
RUN cp -r lee-admin-frontend/dist /prod/lee-admin-frontend

FROM base AS admin-frontend
RUN pnpm add -g serve
COPY --from=admin-frontend-build /prod/lee-admin-frontend/dist /prod/lee-admin-frontend
WORKDIR /prod/lee-admin-frontend
EXPOSE 3003
CMD ["serve", "-s", ".", "-l", "3003"]
