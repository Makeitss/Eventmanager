import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronDown, ChevronUp, CircleAlert, Copy, FileSpreadsheet, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CHUNK, cop, guessMapping, matchProducts, MAX_PRODUCTS, money, productInput, productKey, ROLES, tableToProducts, tidy, type Mapping, type Product, type ProductData, type Role } from '@/lib/inventory';
import { getInventory, importProducts, mapTable, organizeText, removeProduct, saveProduct } from '@/lib/inventory.functions';
import { useAuth } from '@/lib/crm/auth';
import { readFile } from '@/lib/crm/read-sheet';

const KEY = 'crm-inventory';
export function useInventory() {
  const { user, profileReady } = useAuth(); const load = useServerFn(getInventory);
  return useQuery({ queryKey: [KEY, user?.id], enabled: !!user && profileReady, staleTime: 60_000, refetchInterval: 5 * 60_000, queryFn: async () => { const r = await load(); if (!r.ok) throw new Error(r.error); return r.data; } });
}
const stockText = (p: ProductData) => (p.available === false ? 'Agotado' : p.stock !== null ? `${p.stock} en existencia` : p.available ? 'Disponible' : 'Existencias sin confirmar');
const Stock = ({ p }: { p: ProductData }) => <span className={`stock ${p.available === false ? 'out' : p.available ? 'in' : ''}`}>{stockText(p)}</span>;
const priceText = (p: ProductData) => (p.price === null ? 'Sin precio' : cop(p.price));

// ---------- Junto a la respuesta ----------
/** Busca en el inventario lo que menciona el cliente. Solo lo ve el equipo. `messages`: lo que escribió, del más nuevo al más antiguo. */
export function InventoryStrip({ messages }: { messages: string[] }) {
  const { data: items } = useInventory(); const [open, setOpen] = useState(false); const [search, setSearch] = useState('');
  const talk = messages.slice(0, 6).join('\n');
  const found = useMemo(() => matchProducts(talk.split('\n'), items ?? [], 8), [talk, items]);
  const shown = useMemo(() => (search.trim() ? matchProducts([search], items ?? [], 12) : found), [search, items, found]);
  if (!items?.length) return null;
  const first = found[0];
  const copy = (p: Product) => void navigator.clipboard.writeText(p.price === null ? p.name : `${p.name}: ${cop(p.price)}`).then(() => toast.success('Copiado. Pégalo en tu respuesta.'), () => toast.error('El navegador no dejó copiar.'));
  return <section className="inventory-strip" aria-label="Inventario">
    <button type="button" className="inventory-summary" aria-expanded={open} onClick={() => setOpen(!open)}><Package size={15}/><strong>Inventario</strong>
      {first ? <span><b>{first.name}</b> · {priceText(first)} · {stockText(first)}{found.length > 1 && <em> +{found.length - 1}</em>}</span> : <span>Sin productos detectados. Toca para buscar.</span>}{open ? <ChevronDown size={15}/> : <ChevronUp size={15}/>}</button>
    {open && <div className="inventory-open"><label className="inventory-search"><Search size={14}/><input aria-label="Buscar en el inventario" placeholder="Buscar otro producto…" value={search} onChange={(e) => setSearch(e.target.value)}/></label>
      {shown.length ? <ul>{shown.map((p) => <li key={p.id}><div><strong>{p.name}</strong><small>{[p.category, p.details].filter(Boolean).join(' · ')}</small>{p.otherPrices && <small>{p.otherPrices}</small>}</div><div className="inventory-price"><b>{priceText(p)}</b><Stock p={p}/></div><Button type="button" size="icon" variant="ghost" title="Copiar nombre y precio" aria-label={`Copiar ${p.name}`} onClick={() => copy(p)}><Copy size={14}/></Button></li>)}</ul> : <p>No hay coincidencias.</p>}
    </div>}</section>;
}

// ---------- Administrar ----------
interface Preview { title: string; items: ProductData[]; doubtful: string[]; table?: { rows: string[][]; mapping: Mapping; byAi: boolean } }

export function InventoryAdmin() {
  const { data: items, error } = useInventory(); const client = useQueryClient();
  const save = useServerFn(saveProduct); const remove = useServerFn(removeProduct);
  const [search, setSearch] = useState(''); const [limit, setLimit] = useState(50); const [editing, setEditing] = useState<Product | 'new' | null>(null); const [removing, setRemoving] = useState<Product | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: [KEY] });
  const list = search.trim() ? matchProducts([search], items ?? [], 200) : items ?? [];
  async function run(request: Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    const r = await request.catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    if (r.ok) { toast.success(done); await refresh(); } else toast.error(r.error);
    return r.ok;
  }
  if (error) return <p role="alert">{error.message}</p>;
  return <div className="training-grid"><div>
    <section className="training-card"><header><div><h2>Productos</h2><p>{items ? `${items.length.toLocaleString('es-CO')} en el inventario` : 'Cargando…'}. Si un cliente pregunta, Respi da el precio exacto de esta lista. Los otros precios (mayorista, crédito) solo los ve el equipo.</p></div><Button size="sm" variant="outline" onClick={() => setEditing('new')}><Plus size={14}/>Agregar</Button></header>
      {!!items?.length && <label className="inventory-search"><Search size={14}/><input aria-label="Buscar producto" placeholder="Buscar producto…" value={search} onChange={(e) => setSearch(e.target.value)}/></label>}
      {list.length ? <ul className="training-list">{list.slice(0, limit).map((p) => <li key={p.id}><div><strong>{p.name}</strong><small>{[p.category, p.details].filter(Boolean).join(' · ') || 'Sin detalles'}</small></div><div className="inventory-price"><b>{priceText(p)}</b><Stock p={p}/></div><Button size="icon" variant="ghost" title="Editar" aria-label={`Editar: ${p.name}`} onClick={() => setEditing(p)}><Pencil size={14}/></Button><Button size="icon" variant="ghost" title="Eliminar" aria-label={`Eliminar: ${p.name}`} onClick={() => setRemoving(p)}><Trash2 size={14}/></Button></li>)}</ul> : items && <p>{items.length ? 'No hay coincidencias.' : 'Todavía está vacío. Sube tu Excel o pega tu lista de precios.'}</p>}
      {list.length > limit && <Button size="sm" variant="ghost" onClick={() => setLimit(limit + 100)}>Ver más</Button>}
    </section></div>
    <Importer current={items ?? []} onSaved={refresh}/>
    {editing && <ProductDialog item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={(data) => run(save({ data }), 'Producto guardado')}/>}
    <Dialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null); }}><DialogContent><DialogHeader><DialogTitle>Eliminar producto</DialogTitle><DialogDescription>«{removing?.name}» se borrará del inventario y no se puede recuperar.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setRemoving(null)}>Cancelar</Button><Button variant="destructive" onClick={() => { const p = removing!; setRemoving(null); void run(remove({ data: { id: p.id } }), 'Producto eliminado'); }}>Eliminar</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}

function ProductDialog({ item, onClose, onSave }: { item: Product | null; onClose: () => void; onSave: (p: ProductData & { id?: string | undefined }) => Promise<boolean> }) {
  const [f, setF] = useState({ name: item?.name ?? '', category: item?.category ?? '', price: item?.price?.toLocaleString('es-CO') ?? '', otherPrices: item?.otherPrices ?? '', stock: item?.stock?.toString() ?? '', state: item?.available === null || !item ? '' : item.available ? 'si' : 'no', details: item?.details ?? '' });
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const price = f.price.trim() ? money(f.price) : null; const stock = f.stock.trim() ? Number(f.stock) : null;
    if (f.price.trim() && price === null) { setError('Escribe el precio en pesos, por ejemplo 4.800.000.'); return; }
    const available = f.state === 'no' ? false : stock !== null ? stock > 0 : f.state === 'si' ? true : null;
    const parsed = productInput.safeParse({ ...(item ? { id: item.id } : {}), name: f.name, category: f.category, price, otherPrices: f.otherPrices, available, stock: available === false ? 0 : stock, details: f.details });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); const ok = await onSave(parsed.data); setBusy(false); if (ok) onClose();
  }
  const text = (name: 'name' | 'category' | 'price' | 'otherPrices' | 'stock', label: string, max: number, extra = {}) => <label>{label}<input maxLength={max} value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })} {...extra}/></label>;
  return <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}><DialogContent><DialogHeader><DialogTitle>{item ? 'Editar producto' : 'Nuevo producto'}</DialogTitle><DialogDescription>Respi ve el nombre, los detalles, las existencias y el precio. «Otros precios» solo los ve el equipo.</DialogDescription></DialogHeader><form className="member-form" onSubmit={(e) => void submit(e)}>
    {text('name', 'Nombre', 150, { required: true })}{text('category', 'Marca o categoría', 80)}{text('price', 'Precio', 20, { inputMode: 'numeric', placeholder: '4.800.000' })}{text('otherPrices', 'Otros precios (opcional)', 300, { placeholder: 'Mayorista: 4.500.000' })}
    <label>¿Hay existencias?<select value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">Sin confirmar</option><option value="si">Sí</option><option value="no">Agotado</option></select></label>{f.state !== 'no' && text('stock', 'Cantidad (opcional)', 7, { type: 'number', min: 0 })}
    <label className="training-field">Detalles<textarea rows={3} maxLength={600} placeholder="Color, estado, garantía, características" value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })}/></label>{error && <div role="alert" className="form-error">{error}</div>}
    <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>Guardar</Button></DialogFooter></form></DialogContent></Dialog>;
}

function Importer({ current, onSaved }: { current: Product[]; onSaved: () => Promise<unknown> }) {
  const map = useServerFn(mapTable); const organize = useServerFn(organizeText); const send = useServerFn(importProducts);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(''); const [error, setError] = useState(''); const [previews, setPreviews] = useState<Preview[]>([]); const [thousands, setThousands] = useState(false); const [replace, setReplace] = useState(false);
  const reset = () => { setPreviews([]); setThousands(false); setReplace(false); setError(''); };
  const items = previews.flatMap((p) => p.items); const doubtful = previews.flatMap((p) => p.doubtful);
  const known = useMemo(() => new Set(current.map(productKey)), [current]); const updates = items.filter((p) => known.has(productKey(p))).length;
  const cheap = items.filter((p) => p.price !== null && p.price > 0 && p.price < 10_000).length; const unpriced = items.filter((p) => p.price === null).length;

  async function fromText(value: string, title: string): Promise<Preview> {
    const parts: string[] = []; let part = '';
    for (const line of value.split(/\r?\n/).flatMap((l) => l.match(new RegExp(`.{1,${CHUNK}}`, 'g')) ?? [])) { if (part && part.length + line.length > CHUNK) { parts.push(part); part = ''; } part += `${line}\n`; }
    if (part.trim()) parts.push(part);
    if (parts.length > 25) throw new Error('El texto es muy largo. Súbelo como Excel o divídelo.');
    const out: Preview = { title, items: [], doubtful: [] };
    for (const [i, p] of parts.entries()) {
      setBusy(parts.length > 1 ? `Organizando parte ${i + 1} de ${parts.length}…` : 'Organizando la lista…');
      const r = await organize({ data: { text: p } });
      if (!r.ok) throw new Error(r.error);
      out.items.push(...r.data.items); out.doubtful.push(...r.data.doubtful);
    }
    return out;
  }
  async function work(job: () => Promise<Preview[]>) {
    if (busy) return;
    reset(); setBusy('Leyendo…');
    try { const found = await job(); if (found.some((p) => p.items.length || p.doubtful.length)) setPreviews(found); else setError('No encontré productos.'); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer.'); }
    setBusy('');
  }
  const pick = (file: File) => void work(async () => {
    const read = await readFile(file);
    if ('text' in read) return [await fromText(read.text, file.name)];
    const out: Preview[] = [];
    for (const t of read.tables) {
      setBusy(`Analizando «${t.name}»…`);
      const width = Math.max(...t.rows.map((r) => r.length)); const rows = t.rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''));
      const r = await map({ data: { rows: rows.slice(0, 15) } }).catch(() => null);
      const { byAi, ...mapping } = r?.ok ? r.data : { ...guessMapping(rows), byAi: false };
      out.push({ title: t.name, items: tableToProducts(rows, mapping), doubtful: [], table: { rows, mapping, byAi } });
    }
    return out;
  });
  const remap = (scale: boolean, change?: { table: number; column: number; role: Role }) => setPreviews(previews.map((p, i) => {
    if (!p.table) return p;
    const mapping = change?.table === i ? { ...p.table.mapping, roles: p.table.mapping.roles.map((r, c) => (c === change.column ? change.role : (change.role === 'name' || change.role === 'price' || change.role === 'stock') && r === change.role ? 'ignore' as const : r)) } : p.table.mapping;
    const ready = { header: mapping.header, roles: mapping.roles.includes('name') ? mapping.roles : tidy(mapping).roles };
    return { ...p, table: { ...p.table, mapping: ready }, items: tableToProducts(p.table.rows, ready, scale) };
  }));
  async function confirm() {
    setBusy('Guardando…');
    const r = await send({ data: { items, replace } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    if (r.ok) { toast.success(`${r.data.saved.toLocaleString('es-CO')} productos guardados`); reset(); setText(''); await onSaved(); } else setError(r.error);
    setBusy('');
  }
  return <section className="training-card playground"><header><div><h2>Cargar productos</h2><p>Sube un Excel (.xlsx), CSV o texto, o pega tu lista. Revisas todo antes de guardar.</p></div></header>
    {!previews.length && <><label className={`upload-box ${busy ? 'busy' : ''}`}><FileSpreadsheet size={22}/><strong>{busy || 'Elegir archivo'}</strong><span>.xlsx, .csv o .txt, hasta 5 MB</span><input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f); }}/></label>
      <label className="training-field">O pega tu lista<textarea rows={7} maxLength={40_000} disabled={!!busy} placeholder={'SAMSUNG\nA16 128GB negro 620.000\nS25 Ultra 256GB 4.350.000 agotado'} value={text} onChange={(e) => setText(e.target.value)}/></label><Button disabled={!!busy || !text.trim()} onClick={() => void work(async () => [await fromText(text, 'Lista pegada')])}>Organizar con IA</Button></>}
    {error && <div role="alert" className="form-error">{error}</div>}
    {!!previews.length && <div className="import-preview">
      {previews.map((p, i) => p.table && <details key={p.title} open={!p.table.byAi}><summary>Columnas de «{p.title}» · {p.table.byAi ? 'reconocidas por la IA' : 'revísalas: la IA no respondió'}</summary><div className="column-roles">{p.table.mapping.roles.map((role, c) => <label key={c}>{p.table!.rows[p.table!.mapping.header]?.[c] || `Columna ${c + 1}`}<select value={role} onChange={(e) => remap(thousands, { table: i, column: c, role: e.target.value as Role })}>{Object.entries(ROLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>)}</div></details>)}
      <p><strong>{items.length.toLocaleString('es-CO')} productos</strong>{updates > 0 && ` · ${updates} ya existían y se actualizan`}{unpriced > 0 && ` · ${unpriced} sin precio`}</p>
      {cheap > 0 && !thousands && <div className="draft-alert"><CircleAlert size={14}/><span>{cheap} precios son menores de $10.000. ¿La lista está en miles?</span></div>}
      {doubtful.length > 0 && <div className="draft-alert"><CircleAlert size={14}/><span>No se incluyen porque no coinciden con tu texto: {doubtful.slice(0, 8).join(', ')}{doubtful.length > 8 && '…'}. Agrégalos a mano.</span></div>}
      <ul className="training-list">{items.slice(0, 100).map((p, i) => <li key={i}><div><strong>{p.name}</strong><small>{[p.category, p.details, p.otherPrices].filter(Boolean).join(' · ')}</small></div><div className="inventory-price"><b>{priceText(p)}</b><Stock p={p}/></div></li>)}</ul>{items.length > 100 && <p>Se muestran los primeros 100.</p>}
      {previews.some((p) => p.table) && <label className="check-row"><input type="checkbox" checked={thousands} onChange={(e) => { setThousands(e.target.checked); remap(e.target.checked); }}/>Los precios están en miles (4.800 = $4.800.000)</label>}
      {current.length > 0 && <label className="check-row"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)}/>Reemplazar todo: borra los {current.length.toLocaleString('es-CO')} productos actuales y deja solo estos</label>}
      {items.length > MAX_PRODUCTS && <div role="alert" className="form-error">El inventario admite hasta {MAX_PRODUCTS.toLocaleString('es-CO')} productos.</div>}
      <div className="training-save"><Button disabled={!!busy || !items.length || items.length > MAX_PRODUCTS} onClick={() => void confirm()}>{busy || 'Guardar en el inventario'}</Button><Button variant="outline" disabled={!!busy} onClick={reset}>Cancelar</Button></div></div>}
  </section>;
}
