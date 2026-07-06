#!/usr/bin/env bash
# Shell script to trigger the Modjo Batch Sync
# It runs it locally if the Docker container is not active, otherwise inside Docker.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Check if Docker container is running
if docker ps | grep -q "lee_backend_v2_container"; then
    echo "Running Modjo sync inside Docker container (lee_backend_v2_container)..."
    docker exec -it lee_backend_v2_container uv run python trigger_modjo_sync.py
else
    echo "Running Modjo sync locally using uv..."
    cd "$ROOT_DIR/lee-backend-v2" && uv run python trigger_modjo_sync.py
fi
