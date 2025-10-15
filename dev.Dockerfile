FROM node:22.18-alpine3.21 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS build
WORKDIR /usr/src/app
COPY pnpm-workspace.yaml pnpm-lock.yaml .
COPY lee-backend/package.json lee-backend/
COPY lee-extension/package.json lee-extension/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM build AS backend
COPY . .
ARG PORT=4000
ENV PORT=$PORT
EXPOSE $PORT
CMD [ "pnpm", "run", "--filter=lee-backend", "start:dev" ]

FROM build AS extension
# TODO: add a stage to create crx from zip
COPY . .

CMD ["pnpm", "run", "--filter=lee-extension", "dev"]
