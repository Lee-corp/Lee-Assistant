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

RUN pnpm run --filter=lee-extension package
RUN mkdir -p /prod/lee-extension
RUN cp lee-extension/build/*.zip /prod/lee-extension

FROM base AS backend
COPY --from=backend-build /prod/lee-backend /prod/lee-backend
WORKDIR /prod/lee-backend
ARG PORT=4000
ENV PORT=$PORT
EXPOSE $PORT
CMD [ "pnpm", "start:prod" ]

FROM base AS extension
# TODO: add a stage to create crx from zip
COPY --from=extension-build /prod/lee-extension /prod/lee-extension
WORKDIR /prod/lee-extension
CMD ["pnpx", "http-server", "-o", "."]
