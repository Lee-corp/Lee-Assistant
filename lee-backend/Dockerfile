FROM node:22.18-alpine3.21

WORKDIR /app

COPY package*.json ./

RUN yarn install

COPY . .

RUN yarn build

# Default port
ARG PORT=4000

ENV PORT=$PORT

EXPOSE $PORT

CMD [ "node", "dist/main" ]
