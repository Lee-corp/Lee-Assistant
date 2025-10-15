FROM node:22.18-alpine3.21
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

COPY package*.json ./
COPY pnpm*.yaml ./

ENV NODE_ENV=development

RUN pnpm install

COPY . .

# Default port
ARG PORT=4000

ENV PORT=$PORT

EXPOSE $PORT

CMD [ "pnpm", "start:dev" ]
