import os
from google_auth_oauthlib.flow import InstalledAppFlow
from lee_shared.core.config import get_settings, load_settings

SCOPES = ["https://www.googleapis.com/auth/gmail.send"]

def generate_token():
    settings = get_settings()
    if os.path.exists(settings.email.token_path):
        print(f"{settings.email.token_path} already exists!")
        return

    # Requires credentials.json to be in the same folder *just for this step*
    flow = InstalledAppFlow.from_client_secrets_file("credentials.json", SCOPES)
    creds = flow.run_local_server(port=0)
    
    # Save the token
    with open(settings.email.token_path, "w") as token_file:
        token_file.write(creds.to_json())
        
    print(f"✨ {settings.email.token_path} successfully created! You can now move this file to your server.")

if __name__ == "__main__":
    load_settings()
    generate_token()
