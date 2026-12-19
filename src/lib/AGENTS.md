# src/lib

- Lines are never hard-deleted: removeLine (team.server.ts) logs out and deletes the line on the bridge (POST /lines/:id/logout, then DELETE /lines/:id), then sets whatsapp_lines.deleted_at; it refuses if the bridge cannot confirm the logout, so WhatsApp is never left linked unseen. Every line listing and the ingest lookup filter deleted_at IS NULL.
- A logout or deletion sets conversations.hidden_at (hideLineChats); only the inbox views pass inbox: true to hide those chats, so Clientes and Pipeline keep them. A message newer than hidden_at shows the chat again; synced history does not.
- Follow-ups of a chat are shown and changed only with current access to its line (tasks_read policy and ownTask); the browser never writes tasks or any profile column except notif_prefs. A stage is changed, and a draft countdown held or stopped, only by who may handle the chat (mayChangeStage, handledDraft). listPeople gives non-managers only people on their lines (teammates).
- An advisor the customer names receives the chat only if they already attend that line (namedAdvisor in handoff.ts); customer text never grants a chat or line access.
- A note is changed or deleted only by its author while they can still see the chat's line (notes policies).
