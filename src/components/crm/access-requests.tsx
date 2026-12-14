import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/crm/auth';

interface AccessRequest {
  id: string;
  full_name: string;
  business: string;
  whatsapp: string;
  email: string;
  created_at: string;
  reviewed: boolean;
}

const demoRequests: AccessRequest[] = [
  { id: 'demo-1', full_name: 'Paula Herrera', business: 'Tienda de ejemplo', whatsapp: '+57 300 200 0001', email: 'paula@example.com', created_at: '2026-01-15T15:20:00Z', reviewed: false },
  { id: 'demo-2', full_name: 'Mateo Silva', business: 'Accesorios de ejemplo', whatsapp: '+57 300 200 0002', email: 'mateo@example.com', created_at: '2026-01-12T20:05:00Z', reviewed: true },
];

/** Solicitudes del formulario público "Unirme". La base solo deja leerlas a administrador y supervisor. */
export function AccessRequests() {
  const { user, profileReady, demo } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['crm-access-requests', user?.id];
  const [demoRows, setDemoRows] = useState(demoRequests);
  const { data, isError } = useQuery({
    queryKey,
    enabled: !!user && profileReady,
    queryFn: async (): Promise<AccessRequest[]> => {
      const r = await supabase
        .from('access_requests')
        .select('id,full_name,business,whatsapp,email,created_at,reviewed')
        .order('reviewed')
        .order('created_at', { ascending: false })
        .limit(100);
      if (r.error) throw r.error;
      return r.data;
    },
  });
  const review = useMutation({
    mutationFn: async (id: string) => {
      if (!user) {
        setDemoRows((rows) => rows.map((row) => (row.id === id ? { ...row, reviewed: true } : row)));
        return;
      }
      const r = await supabase.from('access_requests').update({ reviewed: true }).eq('id', id).select('id');
      if (r.error || !r.data.length) throw new Error('No se pudo marcar la solicitud');
      await queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: () => toast.success(user ? 'Solicitud revisada' : 'Solicitud revisada en el ejemplo'),
    onError: () => toast.error('No se pudo marcar la solicitud. Intenta de nuevo.'),
  });
  const rows = user ? data : demo ? demoRows : [];
  const pending = rows?.filter((row) => !row.reviewed).length ?? 0;

  return (
    <div className="settings-section">
      <h2>Solicitudes de acceso{pending > 0 && ` · ${pending} sin revisar`}</h2>
      {isError ? (
        <p className="settings-message">No se pudieron cargar las solicitudes.</p>
      ) : !rows ? (
        <p className="settings-message">Cargando solicitudes…</p>
      ) : !rows.length ? (
        <p className="settings-message">Todavía no hay solicitudes.</p>
      ) : (
        <div className="table-scroll">
          <table className="crm-table">
            <thead>
              <tr><th>Nombre</th><th>Negocio</th><th>Contacto</th><th>Fecha</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td><strong>{row.full_name}</strong></td>
                  <td>{row.business}</td>
                  <td>{row.whatsapp}<small>{row.email}</small></td>
                  <td>{new Date(row.created_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })}</td>
                  <td>
                    {row.reviewed ? 'Revisada' : (
                      <Button variant="outline" size="sm" disabled={review.isPending} onClick={() => review.mutate(row.id)}>
                        <Check size={14}/>Marcar revisada
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
