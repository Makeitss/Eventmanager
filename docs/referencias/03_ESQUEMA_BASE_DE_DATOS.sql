-- =====================================================================================
-- 03_ESQUEMA_BASE_DE_DATOS.sql  ·  CRM WhatsApp (Postgres / Lovable Cloud = Supabase)
-- Equivale y AMPLÍA el SQLite del Monitor (chats, messages, directory, syncs, resync) y agrega todo lo que
-- necesita el CRM: usuarios/roles, líneas, contactos, borradores de IA con temporizador, entrenamiento de IA,
-- cola de envío, alertas, tareas, notas, plantillas, auditoría y habeas data.
--
-- INSTRUCCIÓN PARA LOVABLE: crea estas tablas con migraciones, activa RLS en TODAS y completa las políticas
-- siguiendo las reglas de acceso del final. Los roles van en una tabla aparte (user_roles), nunca en profiles.
-- Todos los tiempos de mensajes se guardan en timestamptz (el Monitor usaba segundos epoch).
-- =====================================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;      -- búsqueda por nombre / texto

-- ---------- Tipos ----------
create type app_role        as enum ('admin','supervisor','advisor');
create type line_mode       as enum ('bridge','cloud_api','monitor_extension');   -- cómo se conecta la línea
create type line_status     as enum ('pending_qr','connecting','online','offline','logged_out','banned','error');
create type ai_mode         as enum ('off','copilot','auto');                      -- off = solo humano · copilot = borrador + temporizador
create type draft_status    as enum ('pending','editing','sent','sent_edited','auto_sent','discarded','stale','blocked','failed');
create type msg_source      as enum ('wa_sync','wa_realtime','crm_manual','ai_draft_sent','ai_auto_sent','import_monitor');
create type outbound_status as enum ('queued','sending','sent','delivered','read','failed','cancelled');
create type alert_kind      as enum ('waiting','stale_line','missed_call','draft_expiring','draft_auto_sent','ai_needs_human','line_banned');

-- ---------- Organización y usuarios ----------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'ALVAGARA',
  timezone text not null default 'America/Bogota',
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id),
  full_name text not null,
  avatar_url text,
  active boolean not null default true,
  notif_prefs jsonb not null default '{"browser":true,"sound":true,"email":false}',
  created_at timestamptz default now()
);

create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  unique (user_id, role)
);
create or replace function has_role(_user_id uuid, _role app_role) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from user_roles where user_id = _user_id and role = _role) $$;

-- ---------- Líneas de WhatsApp (Monitor: lines {3112519377: Daniel, ...}) ----------
create table whatsapp_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  phone text not null,                         -- 10 dígitos, sin 57 (norm_line)
  display_name text,                           -- ej. "Línea Daniel"
  advisor_id uuid references profiles(id),     -- asesor titular (Daniel / Daniela / Liliana)
  mode line_mode not null default 'bridge',
  status line_status not null default 'pending_qr',
  bridge_session_id text,                      -- sesión en el puente (Baileys)
  last_qr text,                                -- QR vigente (se borra al vincular)
  last_sync_at timestamptz,                    -- Monitor: syncs.at → "Última lectura" 🟢 < 30 min / 🔴
  last_heartbeat_at timestamptz,
  heartbeat jsonb,                             -- {version, tabs[], wa_version, bridge_version} — sin datos de clientes
  ext_version text, wa_version text,
  send_enabled boolean not null default true,  -- interruptor de envío por línea (kill switch)
  send_rate_per_hour int not null default 120, -- tope anti-baneo
  created_at timestamptz default now(),
  unique (org_id, phone)
);
create table line_members (                    -- qué usuarios ven/atienden una línea
  line_id uuid references whatsapp_lines(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (line_id, user_id)
);

create table sync_log (                        -- Monitor: tabla syncs
  id bigserial primary key,
  line_id uuid references whatsapp_lines(id) on delete cascade,
  at timestamptz not null default now(),
  total_chats int, unread_chats int, chats_changed int, took_ms int
);
create table resync_windows (                  -- Monitor: tabla resync (relectura tras desconexión > 2 h, ventana 24 h, margen 2 h)
  line_id uuid primary key references whatsapp_lines(id) on delete cascade,
  from_t timestamptz not null, until_t timestamptz not null, created_at timestamptz default now(), reason text
);

-- ---------- Contactos / clientes (Monitor: "un cliente = un número") ----------
create table contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  phone text,                                  -- null si WhatsApp oculta el número ("Oculto por WhatsApp")
  wa_ids text[] not null default '{}',         -- ids @c.us y @lid que se unen (same_chat)
  saved_name text, push_name text, detected_name text, title text,
  display_name text generated always as (coalesce(nullif(saved_name,''), nullif(push_name,''), nullif(detected_name,''), nullif(title,''), phone)) stored,
  is_business boolean default false,
  wholesale boolean default false,
  cities text[] default '{}',
  email text,
  tags text[] default '{}',
  custom_fields jsonb default '{}',
  -- habeas data (Ley 1581 de 2012)
  consent_status text default 'unknown',       -- unknown | granted | revoked
  consent_at timestamptz, consent_source text,
  do_not_contact boolean default false,
  deleted_at timestamptz,                      -- supresión lógica (derecho al olvido)
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create unique index on contacts (org_id, phone) where phone is not null and deleted_at is null;
create index on contacts using gin (display_name gin_trgm_ops);

create table directory_entries (               -- Monitor: tabla directory (nombre, número, etiquetas, última actividad; SIN mensajes)
  line_id uuid references whatsapp_lines(id) on delete cascade,
  chat_id text not null,
  phone text, saved_name text, push_name text, title text,
  is_business_contact boolean, archived boolean, labels text[], last_t timestamptz,
  first_seen timestamptz default now(), updated_at timestamptz default now(),
  primary key (line_id, chat_id)
);

-- ---------- Etapas (embudo) configurables ----------
create table pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null, position int not null, color text, is_won boolean default false, is_lost boolean default false,
  unique (org_id, name)
);
-- SEED obligatorio (orden de avance del Monitor): En conversación · Solo mensaje automatizado · Cotizado · Pasado a gerente ·
-- En financiación · Visita agendada · Sin respuesta · Venta cerrada · Perdido

-- ---------- Conversaciones (Monitor: tabla chats + resultado de analyze()) ----------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  line_id uuid not null references whatsapp_lines(id) on delete cascade,
  contact_id uuid not null references contacts(id),
  chat_id text not null,                       -- jid de WhatsApp (…@c.us / …@lid)
  assigned_to uuid references profiles(id),    -- por defecto el asesor titular de la línea
  -- estado de WhatsApp
  unread_count int default 0, archived boolean default false, pinned boolean default false,
  wa_labels text[] default '{}',
  first_t timestamptz, last_t timestamptz, first_seen timestamptz default now(), updated_at timestamptz default now(),
  last_from_me boolean,
  last_message_preview text,
  -- análisis por reglas (analyzer.analyze)
  stage text not null default 'En conversación',
  stage_source text not null default 'reglas', -- reglas | IA | manual | reglas (IA pendiente) | reglas (no requiere IA)
  stage_evidence text,
  main_topic text, products text[] default '{}', models text[] default '{}', payments text[] default '{}',
  cities text[] default '{}', prices int[] default '{}', wholesale boolean default false,
  auto_summary text,
  metrics jsonb default '{}',                  -- n_in, n_out, n_out_auto, n_audio, n_media, n_calls*, first_response_sec, avg_response_sec,
                                               -- median_response_sec, max_response_sec, sla_breaches, avg_customer_response_sec, duration_sec, call_secs…
  waiting boolean default false, waiting_since timestamptz, waiting_sec int, waiting_raw_sec int, closed_reason text,
  cold boolean default false, is_new boolean default false,
  -- IA (classifier): 5 booleanos + tema/modelo/resumen/siguiente_paso/temperatura/evidencia
  ai_summary jsonb, ai_summary_t timestamptz, temperature text,   -- caliente | tibio | frío
  opportunity_score int, opportunity_level text,                   -- Alta ≥ 60 · Media 35–59
  follow_up_priority text,                                         -- 1 Urgente · 2 Alta · 3 Media · 4 Baja
  -- Copiloto
  ai_mode ai_mode not null default 'copilot',
  ai_paused_until timestamptz,                 -- "pausar IA en este chat"
  handoff_to uuid references profiles(id),     -- traspaso a gerente
  unique (line_id, chat_id)
);
create index on conversations (org_id, last_t desc);
create index on conversations (line_id, waiting) where waiting;
create index on conversations (assigned_to, stage);
create index on conversations (stage);

-- ---------- Mensajes (Monitor: tabla messages) ----------
create table messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  conversation_id uuid not null references conversations(id) on delete cascade,
  line_id uuid not null references whatsapp_lines(id),
  wa_message_id text,                          -- id de WhatsApp <fromMe>_<chat>_<clave>
  t timestamptz not null,
  from_me boolean not null,
  type text not null,                          -- chat | image | video | ptt | audio | document | sticker | call_log | revoked | ciphertext | automated_greeting_message | away_message | location | vcard | album | interactive
  body text,                                   -- texto (máx. 3000) o caption (máx. 1000)
  duration real, ack smallint, forwarded boolean default false,
  extra jsonb,                                 -- llamadas: {outcome, duration, video, fields[]}
  is_auto boolean default false,               -- saludo/ausencia automática del número de negocio
  source msg_source not null default 'wa_realtime',
  sender_user_id uuid references profiles(id), -- quién lo envió desde el CRM
  draft_id uuid,                               -- borrador de IA que lo originó
  client_msg_id text,                          -- idempotencia de envíos
  media_url text, media_mime text,
  created_at timestamptz default now()
);
create unique index on messages (line_id, wa_message_id) where wa_message_id is not null;
create unique index on messages (client_msg_id) where client_msg_id is not null;
create index on messages (conversation_id, t);
create index on messages (t);
create index on messages using gin (body gin_trgm_ops);

-- ---------- Envío saliente (cola) ----------
create table outbound_queue (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  line_id uuid not null references whatsapp_lines(id),
  conversation_id uuid not null references conversations(id),
  body text not null,
  source msg_source not null,                  -- crm_manual | ai_draft_sent | ai_auto_sent
  draft_id uuid, requested_by uuid references profiles(id),
  client_msg_id text not null unique,
  status outbound_status not null default 'queued',
  attempts int default 0, last_error text,
  send_after timestamptz default now(),        -- retardo "humano" / límite por hora
  sent_at timestamptz, created_at timestamptz default now()
);

-- ---------- IA: borradores con temporizador (el corazón del copiloto) ----------
create table ai_drafts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  conversation_id uuid not null references conversations(id) on delete cascade,
  line_id uuid not null references whatsapp_lines(id),
  advisor_id uuid references profiles(id),     -- de quién es el entrenamiento que se usó
  trigger_message_id uuid references messages(id),   -- último mensaje del cliente que lo originó
  status draft_status not null default 'pending',
  body text not null,                          -- texto propuesto por la IA
  final_body text,                             -- texto realmente enviado (si lo editó)
  alternatives jsonb default '[]',             -- 2 variantes alternativas
  guidance jsonb default '{}',                 -- {tono, siguiente_mejor_accion, objeciones[], datos_que_faltan[], banderas[]}
  intent text, confidence numeric, needs_human boolean default false, block_reason text,
  model text, prompt_version_id uuid, tokens_in int, tokens_out int, latency_ms int,
  created_at timestamptz not null default now(),
  countdown_seconds int not null default 300,  -- 5 min (configurable por asesor)
  scheduled_send_at timestamptz not null,      -- created_at + countdown (se pausa mientras se edita)
  paused_remaining_sec int,                    -- segundos que faltaban cuando se abrió el editor
  editing_by uuid references profiles(id), editing_heartbeat_at timestamptz,
  resolved_by uuid references profiles(id), resolved_at timestamptz,
  edit_distance int                            -- diferencia entre body y final_body (aprendizaje)
);
create index on ai_drafts (status, scheduled_send_at) where status in ('pending','editing');
create unique index one_live_draft_per_conversation on ai_drafts (conversation_id) where status in ('pending','editing');

-- ---------- IA: entrenamiento por asesor / línea (réplica de la sección de "AI Chat Connect") ----------
create table ai_training_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  advisor_id uuid references profiles(id),
  line_id uuid references whatsapp_lines(id),
  name text not null,
  enabled boolean default true,
  provider text default 'lovable_ai',          -- lovable_ai | zai | openai_compatible
  model text, base_url text,
  api_key_secret_ref text,                     -- la clave NUNCA se guarda en claro ni viaja al navegador: Vault/secrets
  system_prompt text not null default '',      -- "prompt de comportamiento"
  tone text, language text default 'es-CO',
  business_info text,                          -- quiénes somos, horarios, direcciones, políticas
  rules_do text, rules_dont text, escalation_rules text,
  signature text,
  countdown_seconds int not null default 300,
  auto_send_enabled boolean default true,      -- si vence el contador, enviar solo
  auto_send_business_hours_only boolean default false,
  max_auto_per_hour int default 30,
  min_confidence numeric default 0,            -- 0 = no se usa
  typing_delay boolean default true,           -- simular "escribiendo…" antes de enviar
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table ai_prompt_versions (              -- historial y rollback
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references ai_training_profiles(id) on delete cascade,
  version int not null, snapshot jsonb not null, created_by uuid references profiles(id), created_at timestamptz default now(),
  unique (profile_id, version)
);
create table ai_knowledge_items (              -- catálogo, precios, FAQ, políticas, documentos
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references ai_training_profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  kind text not null,                          -- faq | product | policy | document | snippet
  title text, content text not null, file_url text, enabled boolean default true,
  updated_at timestamptz default now()
);
create table ai_examples (                     -- conversaciones ejemplo ("así responde bien")
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references ai_training_profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  customer_message text not null, ideal_reply text not null, notes text,
  source_conversation_id uuid references conversations(id), created_at timestamptz default now()
);
create table ai_feedback (                     -- aprendizaje: lo que el asesor cambió o descartó
  id uuid primary key default gen_random_uuid(),
  draft_id uuid references ai_drafts(id) on delete cascade,
  profile_id uuid references ai_training_profiles(id),
  outcome text not null,                       -- accepted | edited | discarded | auto_sent
  original text, final text, reason text, created_at timestamptz default now()
);
create table ai_classifications (              -- historial de ai-classify (Monitor: ai_summary + ai_summary_t)
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  result jsonb not null, model text, at_last_t timestamptz, created_at timestamptz default now()
);
create table ai_review_queue (                 -- Monitor: ia_worker.QUEUE ("Revisar con IA ahora" va primero)
  conversation_id uuid primary key references conversations(id) on delete cascade,
  requested_by uuid references profiles(id), priority int default 0, created_at timestamptz default now()
);

-- ---------- Trabajo comercial ----------
create table notes (id uuid primary key default gen_random_uuid(), conversation_id uuid references conversations(id) on delete cascade, contact_id uuid references contacts(id), author_id uuid references profiles(id), body text not null, created_at timestamptz default now());
create table tasks (                           -- reemplaza las columnas del Excel de seguimiento: ¿Contactado? / Fecha / Resultado
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  conversation_id uuid references conversations(id) on delete cascade, contact_id uuid references contacts(id),
  assigned_to uuid references profiles(id), title text not null, due_at timestamptz,
  contacted text check (contacted in ('Sí','No','No contestó')), contacted_at date, result_notes text,
  done boolean default false, created_at timestamptz default now()
);
create table quick_replies (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id), owner_id uuid references profiles(id), shortcut text, title text, body text not null, shared boolean default true);
create table stage_history (id bigserial primary key, conversation_id uuid references conversations(id) on delete cascade, from_stage text, to_stage text, source text, evidence text, by_user uuid references profiles(id), at timestamptz default now());

-- ---------- Alertas (alerts.py) ----------
create table alert_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  kind alert_kind not null, line_id uuid references whatsapp_lines(id), conversation_id uuid references conversations(id) on delete cascade,
  advisor_id uuid references profiles(id), title text, body text, reason text,
  created_at timestamptz default now(), last_notified_at timestamptz, resolved_at timestamptz
);
create index on alert_events (org_id, resolved_at);

-- ---------- Configuración (config.json del Monitor) y catálogos de reglas ----------
create table org_settings (
  org_id uuid primary key references organizations(id),
  business_hours jsonb not null default '{"start":"09:00","end":"18:00","days":[0,1,2,3,4]}',
  sla_minutes int not null default 15,
  cold_after_hours int not null default 24,
  no_reply_hours int not null default 3,
  auto_reply_patterns text[] not null default array['Bienvenido(a) a ALVAGARA','Gracias por comunicarte','Sigue respondiendo con mensajes automáticos'],
  followup_patterns text[] not null default array['aún estas interesado','aún estás interesado','aun estas interesado'],
  alerts jsonb not null default '{"enabled":true,"wait_minutes":15,"repeat_minutes":30,"ignore_after_hours":48,"stale_line_minutes":30,"only_business_hours":true}',
  ai jsonb not null default '{"enabled":true,"model_day":null,"model_night":null,"settle_minutes":10,"days_back":2,"pause_seconds_day":30,"pause_seconds_night":2}',
  global_send_kill_switch boolean not null default false,   -- apaga TODO envío (manual y automático)
  global_auto_send_enabled boolean not null default true,
  send_read_receipts boolean not null default false,        -- el Monitor jamás marcaba leído (sin doble check azul)
  retention_days int default 730,
  business_name text default 'ALVAGARA', manager_name text default 'Elizabeth'
);
create table rule_catalogs (                   -- PRODUCTS / PAYMENTS / CITIES / WHOLESALE / etapas regex (04_REGLAS_ANALISIS.ts)
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  kind text not null,                          -- product | payment | city | wholesale | visit | financing_provider | financing_process | manager | followup | courtesy | handoff
  name text, pattern text not null, enabled boolean default true, position int default 0
);

-- ---------- Exportes, auditoría, privacidad ----------
create table export_jobs (id uuid primary key default gen_random_uuid(), org_id uuid, kind text not null, params jsonb, status text default 'queued', file_url text, requested_by uuid references profiles(id), created_at timestamptz default now());
create table audit_log (id bigserial primary key, org_id uuid, user_id uuid, action text not null, entity text, entity_id text, meta jsonb, ip inet, at timestamptz default now());
create table data_requests (id uuid primary key default gen_random_uuid(), contact_id uuid references contacts(id), kind text check (kind in ('access','rectify','delete','revoke_consent')), status text default 'open', created_at timestamptz default now(), closed_at timestamptz);

-- =====================================================================================
-- REGLAS DE ACCESO (RLS) — Lovable debe implementarlas con funciones SECURITY DEFINER
--   can_see_line(uid, line_id)  = admin/supervisor de la org  OR  uid está en line_members  OR  uid = advisor_id de la línea
--   Asesor:      ve y responde solo conversaciones de SUS líneas (o asignadas a él); no ve configuración global ni claves.
--   Supervisor:  ve todo, reasigna, ve métricas de todos los asesores, edita catálogos y alertas, no gestiona usuarios.
--   Admin:       todo, incluida la gestión de usuarios, líneas, kill switch y exportes de datos personales.
--   ai_training_profiles: el asesor edita SOLO el suyo; las claves de API se guardan en secretos del servidor, jamás se devuelven al cliente.
--   messages/conversations: Realtime activado para ai_drafts, messages, conversations, alert_events (filtrado por RLS).
--   Todo acceso a exportes y a "ver número" queda en audit_log.
-- =====================================================================================
