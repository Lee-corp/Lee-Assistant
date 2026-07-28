# Chrome Web Store - Permission Justifications

This document contains the required explanations for each permission used by the Lee Extension when submitting to the Chrome Web Store.

## Permission Explanations

### 1. identity
```
The identity permission (chrome.identity.launchWebAuthFlow) is required to enable secure user authentication via Google OAuth. It allows users to securely log in to their Lee AI Assistant account through an interactive OAuth flow and receive authentication tokens.
```

### 2. storage
```
We use the storage permission to save user preferences and maintain the navigation state across different extension pages (popup and side panel). This ensures a seamless user experience by remembering the last visited page and user settings.
```

### 3. sidePanel
```
The sidePanel permission allows us to display the Lee AI assistant interface in Chrome's side panel, providing users with a convenient, non-intrusive way to interact with their Salesforce opportunities while browsing. This is the core UI component of our extension.
```

### 4. tabs
```
We use the tabs permission to open the extension in a new browser tab when users want an expanded view of the interface. This provides users with flexibility in how they interact with the Lee assistant.
```

### 5. scripting
```
The scripting permission allows our extension to inject necessary scripts into web pages when needed for integration with Salesforce and other CRM platforms. This enables the AI agent to provide contextual assistance based on the current page content.
```

### 6. alarms
```
We use the alarms permission to schedule background tasks for timely notifications and reminders. This ensures that users receive alerts for their scheduled tasks even when the extension popup is closed.
```

### 7. notifications
```
The notifications permission is used to display desktop alerts for user-set reminders. This keeps users informed about critical opportunity-related tasks and upcoming events.
```

### 8. Host Permissions: Specific Backend API Domains
```
Host permissions are required to enable our AI agent to communicate with our backend API servers. We only request access to our specific backend domains (your-backend-api.com and lee-static.nabil-otsm.dev) to fetch opportunity data, authenticate users, send messages to the AI agent, and synchronize information. This ensures minimal and targeted access, protecting user privacy.
```

---

## Privacy Practices Explanation

Use this for the single field privacy practices explanation in the Chrome Web Store:

```
Lee Extension is an AI-powered assistant for Salesforce opportunity management. We collect and process the following data:

- User authentication credentials (stored securely, used for backend API authentication)
- Salesforce opportunity data (processed to provide AI-powered insights)
- User navigation and preference data (stored locally using Chrome's storage API)

All data is transmitted securely over HTTPS to our backend servers. We do not sell or share user data with third parties. Data is used solely to provide the AI assistant functionality.

```
