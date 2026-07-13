#!/usr/bin/env bash
# Shell script to trigger the Modjo Batch Sync
# It runs it locally if the Docker container is not active, otherwise inside Docker.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Check if Docker container is running exactly
if [ "$(docker inspect -f '{{.State.Running}}' lee_backend_v2_container 2>/dev/null)" = "true" ]; then
    echo "Running Modjo sync inside Docker container (lee_backend_v2_container)..."
    if [ -t 0 ] && [ -t 1 ]; then
        docker exec -it lee_backend_v2_container uv run python trigger_modjo_sync.py
    else
        docker exec lee_backend_v2_container uv run python trigger_modjo_sync.py
    fi
else
    echo "Running Modjo sync locally using uv..."
    cd "$ROOT_DIR/lee-backend-v2" && uv run python trigger_modjo_sync.py
fi

