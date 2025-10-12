#!/bin/bash

set -eux
cleanup() {
  sudo docker compose -f docker-compose.dev.yml rm -fsv lee_backend
}

trap cleanup EXIT

sudo docker compose -f docker-compose.dev.yml up --build lee_backend
