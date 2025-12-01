FROM node:22.18-alpine3.21 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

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
