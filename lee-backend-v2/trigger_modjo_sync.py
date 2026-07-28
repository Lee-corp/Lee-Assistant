import asyncio
import argparse
import json
from pathlib import Path
from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db
from lee_backend_v2.services.modjo_sync import get_modjo_sync_service

async def main():
    parser = argparse.ArgumentParser(description="Trigger Modjo manual batch synchronization.")
    parser.add_argument(
        "--secrets",
        type=str,
        default="secrets/modjo_keys.json",
        help="Path to the Modjo secrets JSON file"
    )
    args = parser.parse_args()

    settings = load_settings()
    connect_db(str(settings.db))
    
    try:
        # Load the org_id defined in secrets JSON file
        secrets_path = Path(args.secrets)
        if not secrets_path.exists() and args.secrets == "secrets/modjo_keys.json":
            # Fallback to backend-v2 subdirectory if default path is used and doesn't exist
            secrets_path = Path("lee-backend-v2/secrets/modjo_keys.json")

        if not secrets_path.exists():
            print(f"Error: Secrets file not found at {args.secrets} or fallback path")
            return
            
        with open(secrets_path, "r") as f:
            keys_data = json.load(f)
            
        # Get the first org_id defined in secrets
        org_id = list(keys_data.keys())[0] if keys_data else None
        
        if not org_id:
            print(f"Error: No org_id found in secrets file: {secrets_path}")
            return

        print(f"Using org_id from secrets: {org_id}")
        sync_service = get_modjo_sync_service(org_id)
        print("Starting Modjo Batch Sync...")
        await sync_service.run_manual_batch_sync()
        print("Modjo Batch Sync Completed!")
    except Exception as e:
        print(f"Sync failed with error: {e}")
    finally:
        await disconnect_db()

if __name__ == "__main__":
    asyncio.run(main())
