FROM node:22.18-alpine3.21

WORKDIR /app

COPY package*.json ./

ENV NODE_ENV=development

RUN yarn install

COPY . .

# Default port
ARG PORT=4000

ENV PORT=$PORT

EXPOSE $PORT

CMD [ "yarn", "start:dev" ]
