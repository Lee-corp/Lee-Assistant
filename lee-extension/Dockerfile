FROM node:22.18-alpine3.21 AS base

FROM base AS build

workdir /app
COPY package*.json ./

RUN yarn install

COPY . .

RUN yarn build --zip --no-minify
RUN yarn build --target=firefox-mv2 --zip

FROM base AS serve

WORKDIR /app2

COPY --from=build /app/build/*.zip .

CMD ["npx", "http-server", "-o", "."]
