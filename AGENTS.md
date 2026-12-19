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
- Public sign-up is disabled; access is invite-only and /unirme only stores contact requests, through a server function that limits spam; never insert into access_requests from the browser.
- Sign-in accepts a username mapped to <username>@alvagara.local (no real inbox), so password recovery by email does not work for those accounts.
- Non-admin roles see only /app (inbox); the shell renders "No tienes acceso" for other /app routes, while RLS limits rows to their lines.
- Accounts are managed only in src/lib/team.server.ts (service role); every operation must call requireAdmin first and never return or log a password except the temporary one shown once to the admin.
- The must_change_password flag lives in app_metadata, so only the server can clear it; "Ver como" is a read-only filter and never changes the session.
- Commercial writes (stages, assignment, contact card, tasks) go only through src/lib/commerce.server.ts: it reads with the user's client first (RLS), then writes with the service role; errors meant for users are CommerceError.
- A chat is visible only with current access to its line (can_see_line), never by assignment alone; hand chats and tasks only to people with that access. The browser never updates contacts; supervisors cannot send. Why: removing line access must cut access at once.
- Every stage change is recorded in stage_history; recompute must never write a stage over one set by hand, even if it was set while computing.
- contacts.custom_fields.name_locked means the team edited the name, so WhatsApp sync must not replace saved_name.
- Calls are messages with type call_log (details in extra: outcome, duration, notes), saved only through saveCall; the CRM never carries or records audio. An unanswered call to the customer is not a reply, and an answered call from them is (attends in analysis/rules.ts).
- Who attended a customer comes from who actually replied: recompute stores it in conversations.metrics.served (src/lib/served.ts); chats analyzed before that only show their line. Never present the assignee as the person who attended.
- CHANCE in src/lib/pipeline.ts holds the closing odds behind the forecast; they are assumptions, so the UI must call it an estimate.
- The customer list is paged in the database (CUSTOMER_PAGE); never load every customer in the browser.
- Orders and catalog are out of the first version by the owner's decision.
- Demo data shows only after an explicit toggle (localStorage flag) with a visible banner; signed-out /app shows a sign-in gate.

## WhatsApp bridge
- The bridge lives in the private repo Makeitss/alvagara-whatsapp-bridge; the CRM talks to it only from server code (src/lib/bridge.*) using BRIDGE_URL/BRIDGE_API_KEY, so keys never reach the browser.
- Bridge events land at /api/public/wa-ingest, verified by HMAC (BRIDGE_HMAC_SECRET, 5-min window); only 400/422 mean "discard this event"; any other non-2xx makes the bridge keep it in its disk queue and retry, so nothing is silently dropped.
- Ingestion (src/lib/ingest.server.ts) must stay idempotent: messages are unique by (line_id, wa_message_id), acks never go backwards, empty values never overwrite data, and a stage with stage_source 'manual' is never replaced by the rules.
- Sending goes only through src/lib/send.server.ts: access is checked with the user's client (RLS), client_msg_id is unique, the WhatsApp id is derived from it before sending, and an unconfirmed send is never retried automatically; it stays at ack 0 until WhatsApp confirms it or settleUnconfirmed marks it failed (-1).
- The bridge must refuse a send that waited more than 40 s in line, because the CRM stops waiting at 60 s.
- Live updates use one Realtime channel (useLiveUpdates) that only invalidates queries; data is always re-read through RLS.
- The analysis rules live in src/lib/analysis/rules.ts; never store the pairing QR in the database or log phone numbers or message text.
- docs/PUESTA_EN_MARCHA.md lists the pending database messages and deployment order; keep it current.
- A CRM line maps to a bridge line id via bridge_session_id, else the advisor's first name in lowercase. New lines get a unique bridge_session_id (freeBridgeId) and are created in the bridge with PUT /lines/:id (bridge 0.5.0+); a bridge failure never undoes the CRM line.
- Manual sends pass typing: false so the bridge sends at once; only automatic Respi sends simulate typing.

## AI copilot
- The owner chose Groq and NVIDIA with keys entered in the CRM, as an explicit exception to the AI gateway rule; all calls go through ask() in src/lib/ai-providers.server.ts, which falls back to the next model. Keys are stored encrypted, never returned or logged.
- By the owner's decision (Dec 2026) the AI may quote prices, only from the inventory and only as a tag ([P1]) that code replaces with the exact amount (quote in src/lib/inventory.ts). quoteProblem checks the tag sits next to the right product, variant and condition; any figure the AI writes itself is rejected. For a product that is not in the inventory or has no price it never gives a figure: it suggests that the advisor confirms it. otherPrices (wholesale, credit) and costs never reach the AI, prices in training texts stay hidden by scrub(), and an automatic send is held if the price changed.
- Respi never tells a customer that a product is missing, unavailable or sold out (DENIES in inventory.ts): it offers what there is or, alone, hands off as 'especial'. To know what there is even when the customer names no model, the prompt carries a short CATÁLOGO of every available product grouped by kind (catalog, kindOf), and ofKind adds quotable products of the kind asked («un celular»).
- What the customer asked for is computed by code in src/lib/wishes.ts (wishOf): exact model, version, capacity, color, refused brands, budget, newest. «18 Pro» is never «18 Pro Max»; if the exact item is not listed, Respi says it will confirm it, shows the closest one, and when the customer insists the chat goes to a person («especial»). unknownModels, usedAsNew, repeats and LEAKS reject a draft that names a model not in stock, calls a used phone new, repeats a sent message or copies prompt text. When the AI is at its limit or fails the checks, compose() answers product questions from the inventory (the tester shows why in byCode); ask() with patient waits once, up to 25 s, for a model to free up, and a second AI attempt runs only when compose() has no answer. ignores() rejects a reply that asks what they want after they said it.
- The AI reads the inventory through forCustomer (inventory.ts): internal codes removed, colors and battery health merged into one line per model and price. A name with «BAT n%» is a used phone. Never feed raw rows to the AI.
- Groq's free plan allows about 8,000 tokens per minute per key: keep Respi's prompt short (respi-chats.test.ts checks its size); the full CATÁLOGO goes only when the code found no product for the request.
- The AI must not invent: ai-writer.server.ts checks numbers (inventedNumbers), promises (unsupported), stock (unconfirmedStock) and asks a second model to verify. If a draft cannot be backed, Respi still proposes a message that does not state the missing fact, with needs_human set, so it never goes out by itself ('blocked' is only for attachments it cannot read and do-not-contact customers). Keep every check; the prompt alone is not enough.
- Inventory items are ai_knowledge_items rows with kind 'inventory' and a JSON content; spreadsheet cells are copied by code (the AI only labels columns) and cost columns are always dropped.
- A pulse must answer the bridge long before its 120 s cut, or the work is lost and the same chat starts over forever: tick sets a deadline (PULSE_BUDGET) that reaches every AI and web call through keys.deadline (timeLeft); a draft starts only with DRAFT_NEEDS left, research only with 50 s left, and extra attempts only with 25 s left. A chat that fails is set aside for COOL_DOWN so it never blocks the rest of the line; alone, Respi answers chats left waiting up to 12 hours (RECENT_ALONE), and one whose draft did not go out in 6 minutes (STUCK) goes to a person; alone, a reply that failed to send hands the chat to a person. A reply never offers another brand or kind than the customer asked (brandsAsked, kindsAsked) and shows names cleaned for customers (displayName).
- Drafts are created on the bridge's ai_tick event and sent when scheduled_send_at passes (ai-autopilot.server.ts), only if org and profile switches are on. needs_human, sensitive topics, 3 automatic replies in a row or a 15-minute delay always wait for a person. scheduled_send_at 9999-12-31 means "never by itself".
- By the owner's decision (Dec 2026), «Respi atiende sola» (org_settings.ai.alone, src/lib/ai-alone.server.ts) works per line: alone.lines lists the lines Respi answers and, for each, the advisor who receives its chats (handoffFor). A legacy setting with only handoffTo means every line Respi owns or is a member of, with that one person. On those lines new chats are created assigned to the Respi account (respiOf in ingest), and Respi takes unassigned chats (takeForRespi in commerce.server.ts); chats the owner held are moved to Respi only when the settings are saved, so a chat handed to the owner (for example as supervisor) stays theirs; in the legacy setting it also takes those left with a line owner who is not the receiving advisor; a chat assigned to the receiving advisor or anyone else is theirs. The inbox shows Respi's chats only in its «Respi» tab (useConversations with inbox: true), except when searching; handed-off chats appear in the advisor's «Mías». Each line may have its own Groq key, stored encrypted in the Respi profile (Stored.lines) and used only when Respi answers alone on that line. On its lines Respi writes with its own training, even with the global countdown off, with a random delay (default 30–90 s). It follows only the Respi account's own training (ALONE_RULES and writeAlone in ai-writer.server.ts); from General it uses only business data, knowledge and inventory, because General is written for the copilot. It hands off following the owner's handoff guide, encoded in src/lib/handoff.ts (CASES: type, recipient, urgency, wait message): signalOf catches the immediate cases in code (risk, ready to buy, person, bot, call, after-sales), mustHandOff adds a repeated question and more than 8 messages without progress, and a case the AI picks counts only if the customer's own words back it (acceptPick in handoff.ts: EVIDENCE per case, after-sales only with an after-sales intent, 'al confirmar' only once the guide's question was asked, 'no_sabe' only for a missing business fact); by the owner's decision Respi hands off only when strictly needed, so asking prices, recommendations, older or cheaper models, payment methods or pre-sale warranty never hands off. When no reply passes the checks it sends what it can back or a code-built reply (keepGoing) and hands off only if its previous message was already one (wasFallback). Stickers, deleted messages and auto greetings are not unreadable media (UNREADABLE in ai.server.ts); a late draft is redrafted while the chat is recent; the price-change check reads only $ amounts. Audio, calls and files hand off by their type (MEDIA_CASE); a reply it could not back after three tries, a late send, a changed price or 30 replies in a row hand off as 'sistema'. If the AI is unavailable it retries on the next pulse and hands off only after 15 minutes. Recipients: the line's advisor, or alone.roles (supervisor, tecnico, comercial), or the advisor the customer named (recipientFor). When it hands off, its draft is not sent: the case's wait message goes out with the same delay (after hours, AFTER_HOURS; for a bot question nothing, at once), never mentioning a transfer, and the chat is handed over through handOverBySystem (commerce.server.ts) with a summary note (summarize in ai-writer.server.ts: code-known facts, AI-extracted fields, NO IDENTIFICADO when missing, invented figures dropped; parseSummary renders it as a card in Notas), a task due in 5 (urgent) or 15 minutes, and Respi's draft. The objection guide (src/lib/sales-guide.ts, complete) goes into the prompt by topic for Respi, the copilot and advice, and never into backing or numbers, so it cannot justify a promise. That person becomes a member of Respi's lines so they can write there. Respi never claims to be a person.
- Respi learns from real chats in src/lib/ai-learn.server.ts, at most once an hour (org_settings.ai.learned_at, keep the other keys): an advisor's edit of a Respi draft (ai_feedback 'edited') and what a person replied in chats that reached Venta cerrada, Visita agendada or En financiación become ai_examples rows of the answering profile (notes «Aprendido: …», source_conversation_id set so erasing the customer erases them; the newest MAX_LEARNED are kept). usable() drops personal data, payment details, long numbers, links, the customer's name and any «no hay». Examples teach style only: they never back a promise or a price. Each prompt also carries ESTADO DE LA VENTA (saleState): the greeting for the hour in Colombia on the first business message only (dayPart), the customer's name (contact or nameSaid), what was already asked, the current objection and the next step; when the customer asks for advice (ASKS_ADVICE) Respi recommends one concrete product with plain reasons, researched online, and never asks again. Respi may give its opinion as the store's advisor but never invents sales, experiences or testimonials.
- A draft is requested, sent, discarded or the chat's AI switched only by who handles the chat (mayHandle in ai.server.ts): its assignee, anyone with line access when it is unassigned or Respi's, or an admin; supervisors only read. The advisor's instruction goes in the user message, capped at 300 characters, never in the system rules.
- Every response carries security headers (secured in src/server.ts); frame-ancestors keeps the Lovable editor preview working. Bridge events over MAX_BODY are discarded with 422. Only managers query the bridge server (getBridgeOverview).
- A draft is claimed by changing its status before sending, and its id is the client_msg_id, so it can never go out twice. Any new message makes it stale (expireDrafts).
- Advice for the advisor (advise in ai-writer.server.ts) is never stored or sent; its suggested message passes the same checks and only fills the text box.
- Respi lives in the side panel of the inbox (tabs Respi / Cliente), never over the text box; when the panel is not visible, RespiStatus next to the text box must keep showing the automatic-send countdown.
- The advisor can ask Respi to look up a technical spec on the internet (investigate + research.server.ts: Groq browser_search, then Wikipedia). Only product and detail leave the CRM, never chat text. The quoted evidence must appear in the opened page (cited), the source link is always shown, and prices, stock or policies are never researched. By the owner's decision (Dec 2026), Respi alone also researches when the customer wants a phone for something (needOf: photos, battery, games…): only the inventory model names (or «best smartphones») and the need in English leave the CRM; the pages count only for figures and the second check, never as backing for promises.
- /app/analisis is admin only (adminOnly in insights.server.ts). Every figure is computed in src/lib/insights.ts and the AI only explains it: figures it did not receive are rejected, and customers reach it as [C1] tags that the UI turns into names. It never receives messages or customer names. Its Groq key is stored encrypted next to the others as `informes`.
- Emails, phones, ids and cards are redacted before calling a provider.

## Reports, alerts and personal data
- Dashboard and exports run in src/lib/reports.server.ts with the user's client (RLS) and read in pages of 1000; when a cap is hit they return partial: true and the UI must say so. Exports are admin only and fail if the audit_log row cannot be written.
- Export files are built in the browser by src/lib/crm/write-sheet.ts. Customer text is always written as text, never as a formula.
- Business hours, SLA, alerts and retention are edited only through saveOrgSettings; read them with useOrgSettings or loadConfig, never hard-code 9 to 18.
- org_settings.ai.paused_lines lists the lines where Respi is paused; keep the other keys of that JSON when writing it.
- Erasing a customer (admin.server.ts) deletes the chats and empties the contact last, so it can be retried. Nothing is purged automatically: retention only enables a button.
- Alerts (src/lib/crm/alerts.ts) work only while the app is open.
