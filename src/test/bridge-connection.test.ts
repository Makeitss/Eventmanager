import { afterEach, describe, expect, it, vi } from 'vitest';
import { BridgeError, bridgeConfigured, bridgeFetch, removeBridgeLine } from '@/lib/bridge.server';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('conexión con el puente', () => {
  it('exige la dirección y la clave antes de habilitar las llamadas', () => {
    vi.stubEnv('BRIDGE_URL', '');
    vi.stubEnv('BRIDGE_API_KEY', '');
    expect(bridgeConfigured()).toBe(false);
    vi.stubEnv('BRIDGE_URL', 'https://bridge.example.test');
    expect(bridgeConfigured()).toBe(false);
    vi.stubEnv('BRIDGE_API_KEY', 'test-key');
    expect(bridgeConfigured()).toBe(true);
  });

  it('informa la falta de configuración sin intentar una llamada externa', async () => {
    vi.stubEnv('BRIDGE_URL', '');
    vi.stubEnv('BRIDGE_API_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(bridgeFetch('/health')).rejects.toMatchObject({ status: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('consulta el QR de la línea con la clave solo en el servidor', async () => {
    vi.stubEnv('BRIDGE_URL', 'https://bridge.example.test/');
    vi.stubEnv('BRIDGE_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'pending_qr', qr: 'qr-de-prueba' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(bridgeFetch('/lines/nick/qr')).resolves.toEqual({ status: 'pending_qr', qr: 'qr-de-prueba' });
    expect(fetchMock).toHaveBeenCalledWith('https://bridge.example.test/lines/nick/qr', expect.objectContaining({ method: 'GET' }));
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-key');
  });

  it('conserva el estado HTTP cuando el puente rechaza la clave', async () => {
    vi.stubEnv('BRIDGE_URL', 'https://bridge.example.test');
    vi.stubEnv('BRIDGE_API_KEY', 'wrong-test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no autorizado', { status: 401 })));
    const error = await bridgeFetch('/lines').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BridgeError);
    expect(error).toMatchObject({ status: 401 });
  });
});

describe('eliminar una línea en el puente', () => {
  const setup = (...answers: Response[]) => {
    vi.stubEnv('BRIDGE_URL', 'https://bridge.example.test');
    vi.stubEnv('BRIDGE_API_KEY', 'test-key');
    const fetchMock = vi.fn();
    for (const a of answers) fetchMock.mockResolvedValueOnce(a);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };
  const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });

  it('cierra la sesión y después borra la línea en el servidor', async () => {
    const fetchMock = setup(ok(), ok());
    await expect(removeBridgeLine('nick')).resolves.toEqual({ closed: true, problem: null });
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://bridge.example.test/lines/nick/logout', expect.objectContaining({ method: 'POST' }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://bridge.example.test/lines/nick', expect.objectContaining({ method: 'DELETE' }));
  });

  it('no da la sesión por cerrada si el puente no responde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = setup(new Response('caído', { status: 502 }));
    const r = await removeBridgeLine('nick');
    expect(r.closed).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('avisa si el servidor cerró la sesión pero no sabe borrar líneas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setup(ok(), new Response('Cannot DELETE', { status: 404 }));
    const r = await removeBridgeLine('nick');
    expect(r.closed).toBe(true);
    expect(r.problem).toContain('versión anterior');
  });
});
