import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QUICK_REPLIES } from '@/lib/quick-replies';

const SALES = { detal: 'Al detal', mayor: 'Al por mayor' } as const;
const GROUPS = [...new Set(QUICK_REPLIES.map((q) => `${SALES[q.audience]} · ${q.group}`))];

/** Botón «Respuesta rápida»: busca por título, texto o atajo y pone el texto en la caja, sin enviarlo. */
export function QuickRepliesMenu({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (body: string) => void }) {
  const [query, setQuery] = useState('');
  return <Popover open={open} onOpenChange={(o) => { setQuery(''); onOpenChange(o); }}>
    <PopoverTrigger asChild><Button variant="ghost" size="sm" title="Insertar respuesta rápida (o escribe / en el mensaje)"><MessageSquareText size={15}/><span>Respuesta rápida</span></Button></PopoverTrigger>
    <PopoverContent align="start" side="top" className="quick-replies w-[min(420px,92vw)] p-0">
      <Command>
        <CommandInput placeholder="Buscar respuesta o atajo…" value={query} onValueChange={setQuery}/>
        <CommandList className="max-h-80">
          <CommandEmpty>No hay una respuesta con ese texto.</CommandEmpty>
          {GROUPS.map((g) => <CommandGroup key={g} heading={g}>{QUICK_REPLIES.filter((q) => `${SALES[q.audience]} · ${q.group}` === g).map((q) => <CommandItem key={q.shortcut} value={`${q.shortcut} ${q.title} ${SALES[q.audience]} ${q.body}`} onSelect={() => { onPick(q.body); onOpenChange(false); }}>
            <div className="min-w-0"><div className="flex items-baseline gap-2"><strong className="text-xs">{q.title}</strong><code className="text-[10px] text-muted-foreground">{q.shortcut}</code></div><p className="line-clamp-2 text-[11px] text-muted-foreground">{q.body}</p></div>
          </CommandItem>)}</CommandGroup>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}
