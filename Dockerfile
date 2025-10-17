FROM node:22.18-alpine3.21 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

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
RUN pnpm run --filter=lee-extension build --target=firefox-mv2 --zip
RUN mkdir -p /prod/lee-extension
RUN mkdir -p /prod/lee-extension/chrome /prod/lee-extension/firefox
# TODO: add pem file
RUN pnpx crx3 -o /prod/lee-extension/chrome/lee-extension.crx -z /prod/lee-extension/chrome/lee-extension.zip lee-extension/build/chrome-mv3-prod
RUN cp lee-extension/build/firefox-mv2-prod.zip /prod/lee-extension/firefox/lee-extension.zip
RUN cp /prod/lee-extension/firefox/lee-extension.zip /prod/lee-extension/firefox/lee-extension.xpi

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
CMD ["pnpx", "http-server", "-o", "."]
