// La pantalla de Anuncios: respeta lo que la persona escribió y explica qué falta para empezar.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ clave: true, role: 'admin' }));
vi.mock('@tanstack/react-start', async (real) => ({ ...(await real<object>()), useServerFn: (f: unknown) => f }));
vi.mock('@/lib/crm/auth', () => ({ useAuth: () => ({ user: { id: 'u' }, profileReady: true, role: state.role }) }));
vi.mock('@/lib/ads/measure', async (real) => ({ ...(await real<object>()), glimpse: async () => [{ segundo: 0, data: 'x' }] }));
vi.mock('@/lib/ads.functions', () => { const none = async () => ({ ok: false, error: 'x' }); return {
  getReviews: async () => ({ ok: true, data: { guardar: false, clave: state.clave, filas: [], total: 0, calibracion: [], anuncios: [] } }), getReview: none, analyzeAd: none, compareAds: none, removeAd: none, saveGeminiKey: none, writeAdCopies: none, saveAdPeriod: none, dropAdPeriod: none, linkWhatsappAd: none,
  suggestAd: async () => ({ ok: true, data: { producto: 'De la IA', titulo: 'Título de la IA', perfil_comprador: '', texto_principal: '', boton: '', keywords: [], tipo_cliente: 'cliente_final', objetivo: 'ventas', marca: 'Otra', datos_no_verificados: ['24 meses'] } }),
}; });
import { Ads } from '@/components/crm/ads';

const open = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Ads/></QueryClientProvider>);
URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
afterEach(() => { cleanup(); state.clave = true; });

it('la IA llena solo lo vacío y no cambia lo escrito ni la marca', async () => {
  open(); const product = await screen.findByLabelText(/Qué vendes/); fireEvent.change(product, { target: { value: 'iPhone 15' } });
  fireEvent.change(screen.getByLabelText('Video o imagen del anuncio'), { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } });
  await waitFor(() => expect(screen.getByLabelText(/^Título/)).toHaveValue('Título de la IA')); expect(product).toHaveValue('iPhone 15'); expect(screen.getByLabelText(/tu marca/)).toHaveValue('ALVAGARA'); expect(screen.getByText(/24 meses/)).toBeInTheDocument();
});
it('muestra que está cargando apenas se sube el archivo', async () => {
  open(); fireEvent.change(await screen.findByLabelText('Video o imagen del anuncio'), { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } });
  expect(screen.getByText(/leyendo tu anuncio/)).toBeInTheDocument(); await waitFor(() => expect(screen.queryByText(/leyendo tu anuncio/)).toBeNull()); expect(screen.getByText(/Revisa lo que sugirió/)).toBeInTheDocument();
});
it('ninguna clase se llama como las que ocultan los bloqueadores de publicidad', () => { for (const f of ['src/styles.css', 'src/components/crm/ads.tsx', 'src/components/crm/ads-report.tsx']) expect(readFileSync(f, 'utf8')).not.toMatch(/\.ads?-[a-z]+\s*[{,.:>]|className=[^>]*[\s"`]ads?-/); });
it('un archivo que no sirve se rechaza con el motivo', async () => { open(); fireEvent.change(await screen.findByLabelText('Video o imagen del anuncio'), { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } }); expect(await screen.findByRole('alert')).toHaveTextContent(/MP4/); });
it('sin clave ni tabla dice qué falta', async () => { state.clave = false; open(); expect(await screen.findByText(/conecta Gemini/)).toBeInTheDocument(); expect(screen.getByText(/no se guardan/)).toBeInTheDocument(); expect(screen.queryByText('Analizar anuncio', { selector: 'button[type=submit]' })).toBeNull(); });
