import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EXPORTS, MAX_DAYS, WHOLE, type ExportKind, type RangeInput } from '@/lib/admin';
import { getExport } from '@/lib/admin.functions';
import { useLines } from '@/lib/crm/data';
import { download } from '@/lib/crm/write-sheet';

const KINDS = Object.keys(EXPORTS) as ExportKind[];
/** Descarga con aviso de datos personales. `kinds` limita lo que se ofrece. */
export function ExportDialog({ range, kinds = KINDS, title = 'Exportar', onClose }: { range: RangeInput; kinds?: ExportKind[]; title?: string; onClose: () => void }) {
  const request = useServerFn(getExport); const lines = useLines(); const [kind, setKind] = useState<ExportKind>(kinds[0]!); const [lineId, setLineId] = useState(range.lineId); const [busy, setBusy] = useState(false);
  const whole = WHOLE.includes(kind); const missing = kind === 'mensajes' && !lineId;
  async function run() {
    setBusy(true); const r = await request({ data: { kind, range: { ...range, lineId } } }).catch(() => ({ ok: false as const, error: 'No se pudo crear el archivo. Revisa el periodo e intenta de nuevo.' })); setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    download(r.data, kind === 'google');
    if (r.data.partial) toast.warning('El archivo llegó al límite de filas: faltan datos. Elige un periodo más corto o una línea.'); else toast.success('Archivo descargado');
    onClose();
  }
  return <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>El archivo tiene datos personales de tus clientes. La descarga queda registrada con tu nombre.</DialogDescription></DialogHeader>
    <div className="member-form">
      <label>Qué quieres descargar<select value={kind} onChange={(e) => setKind(e.target.value as ExportKind)}>{kinds.map((k) => <option key={k} value={k}>{EXPORTS[k]}</option>)}</select></label>
      <label>Línea<select value={lineId ?? ''} onChange={(e) => setLineId(e.target.value || null)}><option value="">{kind === 'mensajes' ? 'Elige una línea' : 'Todas las líneas'}</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <p className="text-muted-foreground">{whole ? 'Incluye la información completa, sin importar el periodo.' : `Periodo: ${range.from} a ${range.to}. Cámbialo en el Dashboard (máximo ${MAX_DAYS} días).`}</p>
    </div>
    <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button disabled={busy || missing} onClick={() => void run()}><Download size={15}/>{busy ? 'Preparando…' : 'Descargar'}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
