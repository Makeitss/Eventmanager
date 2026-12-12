<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## CRM architecture
- Keep visual branding, mascot states and the persisted theme in shared presentation components; never let mascot animation or public mockups trigger CRM actions.
- Apply product branding to presentation and metadata only; preserve organization names, account identifiers and customer messages to avoid changing business data.
- Keep the TanStack Start file router and pinned framework versions; source React Router and Deno edge functions are adapted to native routes and server functions to match the managed runtime.
- Keep browser data access on the generated Cloud client with RLS; roles and line membership are server-controlled to prevent privilege escalation.
- Show explicit fictional demo data when signed out and query Cloud only after verified profile initialization; demo mode must never send WhatsApp messages.
- Route-specific CRM views share the workspace shell and auth context; shared metadata defines a unique title and description for each content route.

- / is the public landing; the CRM lives under /app/* and legacy paths 301-redirect there, so public and private surfaces stay separate.
- Public sign-up is disabled; access is invite-only and /unirme only stores contact requests (anon insert-only table).
- Sign-in accepts a username mapped to <username>@alvagara.local (no real inbox), so password recovery by email does not work for those accounts.
- Non-admin roles see only /app (inbox); the shell renders "No tienes acceso" for other /app routes, while RLS limits rows to their lines.
- Demo data shows only after an explicit toggle (localStorage flag) with a visible banner; signed-out /app shows a sign-in gate.

## WhatsApp bridge
- The bridge lives in the private repo Makeitss/alvagara-whatsapp-bridge; the CRM talks to it only from server code (src/lib/bridge.*) using BRIDGE_URL/BRIDGE_API_KEY, so keys never reach the browser.
- Bridge events land at /api/public/wa-ingest, verified by HMAC (BRIDGE_HMAC_SECRET, 5-min window); unsupported events return 501 so nothing is silently dropped.
- A CRM line maps to a bridge line id via bridge_session_id, else the advisor's first name in lowercase.
