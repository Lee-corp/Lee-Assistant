import asyncio
import json
from pathlib import Path
from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db
from lee_backend_v2.services.modjo_sync import get_modjo_sync_service

async def main():
    settings = load_settings()
    connect_db(str(settings.db))
    
    # Load the org_id defined in secrets/modjo_keys.json
    secrets_path = Path("secrets/modjo_keys.json")
    if not secrets_path.exists():
        secrets_path = Path("lee-backend-v2/secrets/modjo_keys.json")
        
    with open(secrets_path, "r") as f:
        keys_data = json.load(f)
        
    # Get the first org_id defined in secrets
    org_id = list(keys_data.keys())[0] if keys_data else None
    
    if not org_id:
        print("Error: No org_id found in secrets/modjo_keys.json")
        await disconnect_db()
        return

    print(f"Using org_id from secrets: {org_id}")
    sync_service = get_modjo_sync_service(org_id)
    print("Starting Modjo Batch Sync...")
    await sync_service.run_manual_batch_sync()
    print("Modjo Batch Sync Completed!")
    await disconnect_db()

if __name__ == "__main__":
    asyncio.run(main())
