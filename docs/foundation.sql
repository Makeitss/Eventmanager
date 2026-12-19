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
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'ALVAGARA',
  timezone text not null default 'America/Bogota',
  created_at timestamptz default now()
);
GRANT ALL ON public.organizations TO service_role;
GRANT SELECT ON public.organizations TO authenticated;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id),
  full_name text not null,
  avatar_url text,
  active boolean not null default true,
  notif_prefs jsonb not null default '{"browser":true,"sound":true,"email":false}',
  created_at timestamptz default now()
);
GRANT ALL ON public.profiles TO service_role;
GRANT SELECT ON public.profiles TO authenticated;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  unique (user_id, role)
);
GRANT ALL ON public.user_roles TO service_role;
GRANT SELECT ON public.user_roles TO authenticated;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
create or replace function has_role(_user_id uuid, _role app_role) returns boolean
language sql stable security definer set search_path = public as
$$ select (auth.uid() is null or _user_id = auth.uid()) and exists (select 1 from user_roles where user_id = _user_id and role = _role) $$;

-- ---------- Líneas de WhatsApp (Monitor: lines {3112519377: Daniel, ...}) ----------
create table public.whatsapp_lines (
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
GRANT ALL ON public.whatsapp_lines TO service_role;
GRANT SELECT ON public.whatsapp_lines TO authenticated;
ALTER TABLE public.whatsapp_lines ENABLE ROW LEVEL SECURITY;
create table public.line_members (                    -- qué usuarios ven/atienden una línea
  line_id uuid references whatsapp_lines(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (line_id, user_id)
);
GRANT ALL ON public.line_members TO service_role;
GRANT SELECT ON public.line_members TO authenticated;
ALTER TABLE public.line_members ENABLE ROW LEVEL SECURITY;

create table public.sync_log (                        -- Monitor: tabla syncs
  id bigserial primary key,
  line_id uuid references whatsapp_lines(id) on delete cascade,
  at timestamptz not null default now(),
  total_chats int, unread_chats int, chats_changed int, took_ms int
);
GRANT ALL ON public.sync_log TO service_role;
GRANT SELECT ON public.sync_log TO authenticated;
ALTER TABLE public.sync_log ENABLE ROW LEVEL SECURITY;
create table public.resync_windows (                  -- Monitor: tabla resync (relectura tras desconexión > 2 h, ventana 24 h, margen 2 h)
  line_id uuid primary key references whatsapp_lines(id) on delete cascade,
  from_t timestamptz not null, until_t timestamptz not null, created_at timestamptz default now(), reason text
);
GRANT ALL ON public.resync_windows TO service_role;
GRANT SELECT ON public.resync_windows TO authenticated;
ALTER TABLE public.resync_windows ENABLE ROW LEVEL SECURITY;

-- ---------- Contactos / clientes (Monitor: "un cliente = un número") ----------
create table public.contacts (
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
GRANT ALL ON public.contacts TO service_role;
GRANT SELECT ON public.contacts TO authenticated;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
create unique index on contacts (org_id, phone) where phone is not null and deleted_at is null;
create index on contacts using gin (display_name gin_trgm_ops);

create table public.directory_entries (               -- Monitor: tabla directory (nombre, número, etiquetas, última actividad; SIN mensajes)
  line_id uuid references whatsapp_lines(id) on delete cascade,
  chat_id text not null,
  phone text, saved_name text, push_name text, title text,
  is_business_contact boolean, archived boolean, labels text[], last_t timestamptz,
  first_seen timestamptz default now(), updated_at timestamptz default now(),
  primary key (line_id, chat_id)
);
GRANT ALL ON public.directory_entries TO service_role;
GRANT SELECT ON public.directory_entries TO authenticated;
ALTER TABLE public.directory_entries ENABLE ROW LEVEL SECURITY;

-- ---------- Etapas (embudo) configurables ----------
create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null, position int not null, color text, is_won boolean default false, is_lost boolean default false,
  unique (org_id, name)
);
GRANT ALL ON public.pipeline_stages TO service_role;
GRANT SELECT ON public.pipeline_stages TO authenticated;
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;
-- SEED obligatorio (orden de avance del Monitor): En conversación · Solo mensaje automatizado · Cotizado · Pasado a gerente ·
-- En financiación · Visita agendada · Sin respuesta · Venta cerrada · Perdido

-- ---------- Conversaciones (Monitor: tabla chats + resultado de analyze()) ----------
create table public.conversations (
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
GRANT ALL ON public.conversations TO service_role;
GRANT SELECT ON public.conversations TO authenticated;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
create index on conversations (org_id, last_t desc);
create index on conversations (line_id, waiting) where waiting;
create index on conversations (assigned_to, stage);
create index on conversations (stage);

-- ---------- Mensajes (Monitor: tabla messages) ----------
create table public.messages (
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
GRANT ALL ON public.messages TO service_role;
GRANT SELECT ON public.messages TO authenticated;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
create unique index on messages (line_id, wa_message_id) where wa_message_id is not null;
create unique index on messages (client_msg_id) where client_msg_id is not null;
create index on messages (conversation_id, t);
create index on messages (t);
create index on messages using gin (body gin_trgm_ops);

-- ---------- Envío saliente (cola) ----------
create table public.outbound_queue (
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
GRANT ALL ON public.outbound_queue TO service_role;
GRANT SELECT ON public.outbound_queue TO authenticated;
ALTER TABLE public.outbound_queue ENABLE ROW LEVEL SECURITY;

-- ---------- IA: borradores con temporizador (el corazón del copiloto) ----------
create table public.ai_drafts (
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
GRANT ALL ON public.ai_drafts TO service_role;
GRANT SELECT ON public.ai_drafts TO authenticated;
ALTER TABLE public.ai_drafts ENABLE ROW LEVEL SECURITY;
create index on ai_drafts (status, scheduled_send_at) where status in ('pending','editing');
create unique index one_live_draft_per_conversation on ai_drafts (conversation_id) where status in ('pending','editing');

-- ---------- IA: entrenamiento por asesor / línea (réplica de la sección de "AI Chat Connect") ----------
create table public.ai_training_profiles (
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
GRANT ALL ON public.ai_training_profiles TO service_role;
GRANT SELECT ON public.ai_training_profiles TO authenticated;
ALTER TABLE public.ai_training_profiles ENABLE ROW LEVEL SECURITY;
create table public.ai_prompt_versions (              -- historial y rollback
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references ai_training_profiles(id) on delete cascade,
  version int not null, snapshot jsonb not null, created_by uuid references profiles(id), created_at timestamptz default now(),
  unique (profile_id, version)
);
GRANT ALL ON public.ai_prompt_versions TO service_role;
GRANT SELECT ON public.ai_prompt_versions TO authenticated;
ALTER TABLE public.ai_prompt_versions ENABLE ROW LEVEL SECURITY;
create table public.ai_knowledge_items (              -- catálogo, precios, FAQ, políticas, documentos
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references ai_training_profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  kind text not null,                          -- faq | product | policy | document | snippet
  title text, content text not null, file_url text, enabled boolean default true,
  updated_at timestamptz default now()
);
GRANT ALL ON public.ai_knowledge_items TO service_role;
GRANT SELECT ON public.ai_knowledge_items TO authenticated;
ALTER TABLE public.ai_knowledge_items ENABLE ROW LEVEL SECURITY;
create table public.ai_examples (                     -- conversaciones ejemplo ("así responde bien")
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references ai_training_profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  customer_message text not null, ideal_reply text not null, notes text,
  source_conversation_id uuid references conversations(id), created_at timestamptz default now()
);
GRANT ALL ON public.ai_examples TO service_role;
GRANT SELECT ON public.ai_examples TO authenticated;
ALTER TABLE public.ai_examples ENABLE ROW LEVEL SECURITY;
create table public.ai_feedback (                     -- aprendizaje: lo que el asesor cambió o descartó
  id uuid primary key default gen_random_uuid(),
  draft_id uuid references ai_drafts(id) on delete cascade,
  profile_id uuid references ai_training_profiles(id),
  outcome text not null,                       -- accepted | edited | discarded | auto_sent
  original text, final text, reason text, created_at timestamptz default now()
);
GRANT ALL ON public.ai_feedback TO service_role;
GRANT SELECT ON public.ai_feedback TO authenticated;
ALTER TABLE public.ai_feedback ENABLE ROW LEVEL SECURITY;
create table public.ai_classifications (              -- historial de ai-classify (Monitor: ai_summary + ai_summary_t)
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  result jsonb not null, model text, at_last_t timestamptz, created_at timestamptz default now()
);
GRANT ALL ON public.ai_classifications TO service_role;
GRANT SELECT ON public.ai_classifications TO authenticated;
ALTER TABLE public.ai_classifications ENABLE ROW LEVEL SECURITY;
create table public.ai_review_queue (                 -- Monitor: ia_worker.QUEUE ("Revisar con IA ahora" va primero)
  conversation_id uuid primary key references conversations(id) on delete cascade,
  requested_by uuid references profiles(id), priority int default 0, created_at timestamptz default now()
);
GRANT ALL ON public.ai_review_queue TO service_role;
GRANT SELECT ON public.ai_review_queue TO authenticated;
ALTER TABLE public.ai_review_queue ENABLE ROW LEVEL SECURITY;

-- ---------- Trabajo comercial ----------
create table public.notes (id uuid primary key default gen_random_uuid(), conversation_id uuid references conversations(id) on delete cascade, contact_id uuid references contacts(id), author_id uuid references profiles(id), body text not null, created_at timestamptz default now());
GRANT ALL ON public.notes TO service_role;
GRANT SELECT ON public.notes TO authenticated;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
create table public.tasks (                           -- reemplaza las columnas del Excel de seguimiento: ¿Contactado? / Fecha / Resultado
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  conversation_id uuid references conversations(id) on delete cascade, contact_id uuid references contacts(id),
  assigned_to uuid references profiles(id), title text not null, due_at timestamptz,
  contacted text check (contacted in ('Sí','No','No contestó')), contacted_at date, result_notes text,
  done boolean default false, created_at timestamptz default now()
);
GRANT ALL ON public.tasks TO service_role;
GRANT SELECT ON public.tasks TO authenticated;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
create table public.quick_replies (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id), owner_id uuid references profiles(id), shortcut text, title text, body text not null, shared boolean default true);
GRANT ALL ON public.quick_replies TO service_role;
GRANT SELECT ON public.quick_replies TO authenticated;
ALTER TABLE public.quick_replies ENABLE ROW LEVEL SECURITY;
create table public.stage_history (id bigserial primary key, conversation_id uuid references conversations(id) on delete cascade, from_stage text, to_stage text, source text, evidence text, by_user uuid references profiles(id), at timestamptz default now());
GRANT ALL ON public.stage_history TO service_role;
GRANT SELECT ON public.stage_history TO authenticated;
ALTER TABLE public.stage_history ENABLE ROW LEVEL SECURITY;

-- ---------- Alertas (alerts.py) ----------
create table public.alert_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  kind alert_kind not null, line_id uuid references whatsapp_lines(id), conversation_id uuid references conversations(id) on delete cascade,
  advisor_id uuid references profiles(id), title text, body text, reason text,
  created_at timestamptz default now(), last_notified_at timestamptz, resolved_at timestamptz
);
GRANT ALL ON public.alert_events TO service_role;
GRANT SELECT ON public.alert_events TO authenticated;
ALTER TABLE public.alert_events ENABLE ROW LEVEL SECURITY;
create index on alert_events (org_id, resolved_at);

-- ---------- Configuración (config.json del Monitor) y catálogos de reglas ----------
create table public.org_settings (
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
GRANT ALL ON public.org_settings TO service_role;
GRANT SELECT ON public.org_settings TO authenticated;
ALTER TABLE public.org_settings ENABLE ROW LEVEL SECURITY;
create table public.rule_catalogs (                   -- PRODUCTS / PAYMENTS / CITIES / WHOLESALE / etapas regex (04_REGLAS_ANALISIS.ts)
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  kind text not null,                          -- product | payment | city | wholesale | visit | financing_provider | financing_process | manager | followup | courtesy | handoff
  name text, pattern text not null, enabled boolean default true, position int default 0
);
GRANT ALL ON public.rule_catalogs TO service_role;
GRANT SELECT ON public.rule_catalogs TO authenticated;
ALTER TABLE public.rule_catalogs ENABLE ROW LEVEL SECURITY;

-- ---------- Exportes, auditoría, privacidad ----------
create table public.export_jobs (id uuid primary key default gen_random_uuid(), org_id uuid, kind text not null, params jsonb, status text default 'queued', file_url text, requested_by uuid references profiles(id), created_at timestamptz default now());
GRANT ALL ON public.export_jobs TO service_role;
GRANT SELECT ON public.export_jobs TO authenticated;
ALTER TABLE public.export_jobs ENABLE ROW LEVEL SECURITY;
create table public.audit_log (id bigserial primary key, org_id uuid, user_id uuid, action text not null, entity text, entity_id text, meta jsonb, ip inet, at timestamptz default now());
GRANT ALL ON public.audit_log TO service_role;
GRANT SELECT ON public.audit_log TO authenticated;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
create table public.data_requests (id uuid primary key default gen_random_uuid(), contact_id uuid references contacts(id), kind text check (kind in ('access','rectify','delete','revoke_consent')), status text default 'open', created_at timestamptz default now(), closed_at timestamptz);
GRANT ALL ON public.data_requests TO service_role;
GRANT SELECT ON public.data_requests TO authenticated;
ALTER TABLE public.data_requests ENABLE ROW LEVEL SECURITY;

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

-- Foundation: tenant and line boundaries are enforced server-side.
CREATE FUNCTION public.current_org() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT org_id FROM profiles WHERE id=auth.uid() AND active $$;
CREATE FUNCTION public.is_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role IN ('admin','supervisor')) $$;
CREATE FUNCTION public.can_see_line(uid uuid, target_line uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT (auth.uid() IS NULL OR uid = auth.uid()) AND EXISTS(SELECT 1 FROM whatsapp_lines l JOIN profiles p ON p.org_id=l.org_id AND p.id=uid AND p.active WHERE l.id=target_line AND (l.advisor_id=uid OR EXISTS(SELECT 1 FROM line_members m WHERE m.line_id=l.id AND m.user_id=uid) OR EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=uid AND r.role IN ('admin','supervisor')))) $$;
CREATE FUNCTION public.can_see_conversation(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM conversations c WHERE c.id=target AND c.org_id=public.current_org() AND public.can_see_line(auth.uid(),c.line_id)) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,app_role),public.current_org(),public.is_manager(),public.can_see_line(uuid,uuid),public.can_see_conversation(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,app_role),public.current_org(),public.is_manager(),public.can_see_line(uuid,uuid),public.can_see_conversation(uuid) TO authenticated,service_role;
CREATE POLICY "organizations_read" ON public.organizations FOR SELECT TO authenticated USING (id=(select public.current_org()));
CREATE POLICY "profiles_read" ON public.profiles FOR SELECT TO authenticated USING (id=(select auth.uid()) OR (org_id=(select public.current_org()) AND (select public.is_manager())));
CREATE POLICY "user_roles_read" ON public.user_roles FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE POLICY "whatsapp_lines_read" ON public.whatsapp_lines FOR SELECT TO authenticated USING (public.can_see_line((select auth.uid()),id));
CREATE POLICY "line_members_read" ON public.line_members FOR SELECT TO authenticated USING (user_id=(select auth.uid()) OR public.can_see_line((select auth.uid()),line_id));
CREATE POLICY "sync_log_read" ON public.sync_log FOR SELECT TO authenticated USING (public.can_see_line((select auth.uid()),line_id));
CREATE POLICY "resync_windows_read" ON public.resync_windows FOR SELECT TO authenticated USING (public.can_see_line((select auth.uid()),line_id));
CREATE POLICY "contacts_read" ON public.contacts FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND ((select public.is_manager()) OR EXISTS(SELECT 1 FROM public.conversations c WHERE c.contact_id=contacts.id)));
CREATE POLICY "directory_entries_read" ON public.directory_entries FOR SELECT TO authenticated USING (public.can_see_line((select auth.uid()),line_id));
CREATE POLICY "pipeline_stages_read" ON public.pipeline_stages FOR SELECT TO authenticated USING (org_id=(select public.current_org()));
CREATE POLICY "conversations_read" ON public.conversations FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND public.can_see_line((select auth.uid()),line_id));
CREATE POLICY "messages_read" ON public.messages FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "outbound_queue_read" ON public.outbound_queue FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "ai_drafts_read" ON public.ai_drafts FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "ai_training_profiles_read" ON public.ai_training_profiles FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND (advisor_id=(select auth.uid()) OR (select public.is_manager())));
CREATE POLICY "ai_prompt_versions_read" ON public.ai_prompt_versions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.ai_training_profiles p WHERE p.id=profile_id));
CREATE POLICY "ai_knowledge_items_read" ON public.ai_knowledge_items FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND EXISTS(SELECT 1 FROM public.ai_training_profiles p WHERE p.id=profile_id));
CREATE POLICY "ai_examples_read" ON public.ai_examples FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND EXISTS(SELECT 1 FROM public.ai_training_profiles p WHERE p.id=profile_id));
CREATE POLICY "ai_feedback_read" ON public.ai_feedback FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.ai_drafts d WHERE d.id=draft_id));
CREATE POLICY "ai_classifications_read" ON public.ai_classifications FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "ai_review_queue_read" ON public.ai_review_queue FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "notes_read" ON public.notes FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "tasks_read" ON public.tasks FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND (conversation_id IS NULL OR public.can_see_conversation(conversation_id)) AND (assigned_to=(select auth.uid()) OR (select public.is_manager())));
CREATE POLICY "quick_replies_read" ON public.quick_replies FOR SELECT TO authenticated USING (org_id=(select public.current_org()));
CREATE POLICY "stage_history_read" ON public.stage_history FOR SELECT TO authenticated USING (public.can_see_conversation(conversation_id));
CREATE POLICY "alert_events_read" ON public.alert_events FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND (advisor_id=(select auth.uid()) OR public.can_see_line((select auth.uid()),line_id)));
CREATE POLICY "org_settings_read" ON public.org_settings FOR SELECT TO authenticated USING (org_id=(select public.current_org()));
CREATE POLICY "rule_catalogs_read" ON public.rule_catalogs FOR SELECT TO authenticated USING (org_id=(select public.current_org()));
CREATE POLICY "export_jobs_read" ON public.export_jobs FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND (select public.is_manager()));
CREATE POLICY "audit_log_read" ON public.audit_log FOR SELECT TO authenticated USING (org_id=(select public.current_org()) AND (select public.is_manager()));
CREATE POLICY "data_requests_read" ON public.data_requests FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.contacts c WHERE c.id=contact_id) AND (select public.is_manager()));

-- profiles: desde el navegador solo las preferencias de avisos; organización, nombre y estado los cambia el servidor.
GRANT UPDATE(notif_prefs) ON public.profiles TO authenticated;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated USING (id=(select auth.uid())) WITH CHECK(id=(select auth.uid()));
-- contacts: sin UPDATE desde el navegador; la ficha se cambia solo por el servidor (commerce.server.ts).
-- tasks: sin escritura desde el navegador; los seguimientos se crean y cambian solo por el servidor (commerce.server.ts).
GRANT INSERT,UPDATE,DELETE ON public.notes TO authenticated;
CREATE POLICY tasks_insert ON public.tasks FOR INSERT TO authenticated WITH CHECK(org_id=(select public.current_org()) AND assigned_to=(select auth.uid()) AND (conversation_id IS NULL OR public.can_see_conversation(conversation_id)));
CREATE POLICY tasks_update ON public.tasks FOR UPDATE TO authenticated USING(org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin'))) WITH CHECK(org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin')));
CREATE POLICY tasks_delete ON public.tasks FOR DELETE TO authenticated USING(org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin')));
CREATE POLICY notes_insert ON public.notes FOR INSERT TO authenticated WITH CHECK(author_id=(select auth.uid()) AND public.can_see_conversation(conversation_id));
CREATE POLICY notes_update ON public.notes FOR UPDATE TO authenticated USING(author_id=(select auth.uid()) AND public.can_see_conversation(conversation_id)) WITH CHECK(author_id=(select auth.uid()) AND public.can_see_conversation(conversation_id));
CREATE POLICY notes_delete ON public.notes FOR DELETE TO authenticated USING(author_id=(select auth.uid()) AND public.can_see_conversation(conversation_id));
GRANT UPDATE ON public.org_settings TO authenticated;
CREATE POLICY settings_update ON public.org_settings FOR UPDATE TO authenticated USING(org_id=(select public.current_org()) AND public.has_role((select auth.uid()),'admin')) WITH CHECK(org_id=(select public.current_org()) AND public.has_role((select auth.uid()),'admin'));
-- This is private provider configuration, never readable by browsers.
REVOKE SELECT ON public.ai_training_profiles FROM authenticated;
GRANT SELECT(id,org_id,advisor_id,line_id,name,enabled,provider,model,base_url,system_prompt,tone,language,business_info,rules_do,rules_dont,escalation_rules,signature,countdown_seconds,auto_send_enabled,auto_send_business_hours_only,max_auto_per_hour,min_confidence,typing_delay,created_at,updated_at) ON public.ai_training_profiles TO authenticated;
CREATE INDEX profiles_org_idx ON profiles(org_id);
CREATE INDEX line_members_user_idx ON line_members(user_id,line_id);
CREATE INDEX conversations_contact_idx ON conversations(contact_id);
CREATE INDEX whatsapp_lines_org_idx ON whatsapp_lines(org_id);
INSERT INTO organizations(id,name) VALUES ('00000000-0000-4000-8000-000000000001','ALVAGARA');
INSERT INTO org_settings(org_id,global_auto_send_enabled) VALUES('00000000-0000-4000-8000-000000000001',false);
-- Only verified identities can enter the CRM. The first verified user is assigned admin under a transaction lock.
CREATE FUNCTION public.initialize_crm_profile() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); org uuid; first_admin boolean;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=uid AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Verifica tu correo antes de entrar'; END IF;
 PERFORM pg_advisory_xact_lock(61012026);
 SELECT org_id INTO org FROM profiles WHERE id=uid;
 IF org IS NOT NULL THEN RETURN org; END IF;
 SELECT NOT EXISTS(SELECT 1 FROM user_roles WHERE role='admin') INTO first_admin;
 IF NOT first_admin THEN RAISE EXCEPTION 'Tu cuenta necesita una invitación del administrador'; END IF;
 org:='00000000-0000-4000-8000-000000000001';
 INSERT INTO profiles(id,org_id,full_name) SELECT uid,org,coalesce(nullif(raw_user_meta_data->>'full_name',''),'Administrador') FROM auth.users WHERE id=uid;
 INSERT INTO user_roles(user_id,role) VALUES(uid,'admin');
 RETURN org;
END $$;
REVOKE EXECUTE ON FUNCTION public.initialize_crm_profile() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.initialize_crm_profile() TO authenticated;
CREATE FUNCTION public.on_crm_verified_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE first_admin boolean;
BEGIN
 IF NEW.email_confirmed_at IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(61012026);
 IF EXISTS(SELECT 1 FROM profiles WHERE id=NEW.id) THEN RETURN NEW; END IF;
 SELECT NOT EXISTS(SELECT 1 FROM user_roles WHERE role='admin') INTO first_admin;
 IF first_admin THEN
 INSERT INTO profiles(id,org_id,full_name) VALUES(NEW.id,'00000000-0000-4000-8000-000000000001',coalesce(nullif(NEW.raw_user_meta_data->>'full_name',''),'Administrador'));
 INSERT INTO user_roles(user_id,role) VALUES(NEW.id,'admin');
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.on_crm_verified_user() FROM public,anon,authenticated;
CREATE TRIGGER crm_verified_user AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.on_crm_verified_user();
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','En conversación',0,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Solo mensaje automatizado',1,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Cotizado',2,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Pasado a gerente',3,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','En financiación',4,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Visita agendada',5,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Sin respuesta',6,false,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Venta cerrada',7,true,false);
INSERT INTO pipeline_stages(org_id,name,position,is_won,is_lost) VALUES('00000000-0000-4000-8000-000000000001','Perdido',8,false,true);
