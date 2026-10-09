---
"lee-extension": minor
---

Add file attachments in chat — attach files to messages in the opportunity chat (text-extractable files + PDF). Gated behind the new `PLASMO_PUBLIC_CHAT_ATTACHMENTS_ENABLED` flag (default off) with a matching `CHAT_ATTACHMENTS_ENABLED` backend flag, so the feature ships fully disabled and can be toggled independently on either side.
