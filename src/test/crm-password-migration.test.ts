import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sql = readFileSync('drizzle/migrations/0003_crm_password_gate_and_realtime.sql', 'utf8');

describe('requested CRM access migration', () => {
  it('excludes inactive accounts and accounts required to change their password', () => {
    expect(sql).toContain("SELECT org_id FROM profiles WHERE id=auth.uid() AND active AND coalesce((auth.jwt()->'app_metadata'->>'must_change_password')::boolean,false)=false");
  });

  it('requires organization access before accepting admin or supervisor roles', () => {
    expect(sql).toContain("SELECT public.current_org() IS NOT NULL AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role IN ('admin','supervisor'))");
  });

  it('grants the requested service permissions', () => {
    expect(sql).toContain('GRANT SELECT, INSERT ON public.access_requests TO service_role;');
    expect(sql).toContain('GRANT USAGE ON SEQUENCE public.audit_log_id_seq TO service_role;');
    expect(sql).toContain('GRANT USAGE ON SEQUENCE public.stage_history_id_seq TO service_role;');
  });

  it('enables realtime for precisely the three requested tables', () => {
    expect(sql).toContain('ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations, public.messages, public.ai_drafts;');
    expect(sql.match(/ALTER PUBLICATION/g)).toHaveLength(1);
  });
});