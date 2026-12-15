ALTER TABLE public.whatsapp_lines ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
COMMENT ON COLUMN public.whatsapp_lines.deleted_at IS 'Línea eliminada por el administrador: no se lista ni recibe eventos; sus chats se conservan para Clientes.';
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
COMMENT ON COLUMN public.conversations.hidden_at IS 'Oculta de la Bandeja desde que su línea cerró sesión o fue eliminada; vuelve con un mensaje nuevo.';
ALTER TABLE public.whatsapp_lines DROP CONSTRAINT whatsapp_lines_org_id_phone_key;
CREATE UNIQUE INDEX whatsapp_lines_org_id_phone_key ON public.whatsapp_lines (org_id, phone) WHERE deleted_at IS NULL;
CREATE INDEX conversations_line_visible_idx ON public.conversations (line_id) WHERE hidden_at IS NULL;