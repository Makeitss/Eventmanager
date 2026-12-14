// Derechos del cliente sobre sus datos (Ley 1581 de 2012), dentro de su ficha.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { CONSENT, consentInput } from '@/lib/admin';
import { deleteContactData, getContactFile, saveConsent } from '@/lib/admin.functions';
import { useAuth } from '@/lib/crm/auth';
import { shortDate, useSave } from '@/lib/crm/commerce';
import { download } from '@/lib/crm/write-sheet';

export function PersonalData({ contactId, name, onErased }: { contactId: string; name: string; onErased: () => void }) {
  const { role } = useAuth(); const client = useQueryClient(); const save = useSave(); const key = ['crm-consent', contactId];
  const consent = useServerFn(saveConsent); const file = useServerFn(getContactFile); const erase = useServerFn(deleteContactData);
  const [open, setOpen] = useState<'granted' | 'revoked' | 'erase' | null>(null); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const { data, error } = useQuery({ queryKey: key, queryFn: async () => {
    const r = await supabase.from('contacts').select('consent_status,consent_at,consent_source').eq('id', contactId).single();
    if (r.error) throw r.error;
    return r.data;
  } });
  const status = (data?.consent_status ?? 'unknown') as keyof typeof CONSENT;
  const show = (what: typeof open) => { setText(''); setOpen(what); };
  async function submit() {
    if (!open) return;
    setBusy(true);
    const ok = open === 'erase'
      ? await save(erase({ data: { contactId } }), 'Los datos del cliente se eliminaron')
      : await save(consent({ data: { contactId, status: open, source: text.trim() } }), open === 'granted' ? 'Autorización registrada' : 'Retiro registrado: ya no se le puede escribir');
    setBusy(false);
    if (!ok) return;
    void client.invalidateQueries({ queryKey: key }); setOpen(null);
    if (open === 'erase') onErased();
  }
  async function exportData() {
    setBusy(true); const r = await file({ data: { contactId } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    download(r.data);
    if (r.data.partial) toast.warning('El chat es muy largo: el archivo no incluye todos los mensajes.'); else toast.success('Archivo descargado');
  }
  const ready = open === 'erase' ? text.trim().toUpperCase() === 'ELIMINAR' : !!open && consentInput.safeParse({ contactId, status: open, source: text }).success;
  return <section className="sheet-section"><h3>Datos personales</h3>
    {error ? <p role="alert">No se pudo leer la autorización.</p> : <p><ShieldCheck size={14}/> Autorización: <strong>{CONSENT[status] ?? CONSENT.unknown}</strong>{data?.consent_at && ` · ${shortDate(data.consent_at)}`}{data?.consent_source && <><br/>{data.consent_source}</>}</p>}
    <div className="privacy-actions">
      {status !== 'granted' && <Button size="sm" variant="outline" onClick={() => show('granted')}>Registrar autorización</Button>}
      {status !== 'revoked' && <Button size="sm" variant="outline" onClick={() => show('revoked')}>Registrar retiro</Button>}
      {role === 'admin' && <><Button size="sm" variant="outline" disabled={busy} onClick={() => void exportData()}><Download size={13}/>Descargar sus datos</Button><Button size="sm" variant="outline" onClick={() => show('erase')}><Trash2 size={13}/>Eliminar sus datos</Button></>}
    </div>
    <Dialog open={!!open} onOpenChange={(o) => { if (!o && !busy) setOpen(null); }}><DialogContent>
      <DialogHeader><DialogTitle>{open === 'erase' ? `Eliminar los datos de ${name}` : open === 'granted' ? 'Registrar autorización' : 'Registrar retiro'}</DialogTitle>
        <DialogDescription>{open === 'erase' ? 'Se borran del CRM su nombre, número, chats, notas y seguimientos. No se puede deshacer. No borra nada del WhatsApp del celular, y si vuelve a escribir aparecerá como un cliente nuevo.' : open === 'granted' ? 'Escribe cómo aceptó que guardes y uses sus datos.' : 'El cliente ya no quiere que uses sus datos. Se bloquean los envíos a este número.'}</DialogDescription></DialogHeader>
      <form className="member-form" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void submit(); }}>
        <label>{open === 'erase' ? 'Escribe ELIMINAR para confirmar' : 'Cómo lo hizo'}<input autoFocus maxLength={200} placeholder={open === 'erase' ? '' : 'Por ejemplo, respondió «acepto» por WhatsApp'} value={text} onChange={(e) => setText(e.target.value)}/></label>
        <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(null)}>Cancelar</Button><Button type="submit" variant={open === 'erase' ? 'destructive' : 'default'} disabled={!ready || busy}>{busy ? 'Guardando…' : open === 'erase' ? 'Eliminar para siempre' : 'Guardar'}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </section>;
}
