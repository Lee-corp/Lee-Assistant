FROM node:22.18-alpine3.21

WORKDIR /app

COPY package*.json ./

ENV NODE_ENV=development

RUN yarn install

COPY . .

CMD yarn dev
