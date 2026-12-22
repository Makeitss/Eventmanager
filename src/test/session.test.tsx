import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Sesión simulada: ninguna prueba de este archivo toca la base real.
type Listener = (event: string, session: { user: { id: string } } | null) => void;
const mock = vi.hoisted(() => ({
  userId: "user-1",
  listeners: [] as Listener[],
  rpc: vi.fn(),
  save: vi.fn(),
  releaseSettings: () => {},
}));

vi.mock("@/integrations/supabase/client", () => {
  const settings = {
    sla_minutes: 42,
    cold_after_hours: 72,
    business_hours: { start: "08:00", end: "19:00", days: [0, 5] },
    alerts: { wait_minutes: 20 },
    ai: {},
    retention_days: 400,
    global_send_kill_switch: false,
  };
  const from = (table: string) => {
    const result =
      table === "user_roles"
        ? { data: [{ role: "admin" }], error: null }
        : { data: [] as unknown[], error: null };
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      limit: () => query,
      single: () =>
        new Promise((resolve) => {
          const before = mock.releaseSettings;
          mock.releaseSettings = () => {
            before();
            resolve({ data: settings, error: null });
          };
        }),
      then: (resolve: (value: unknown) => void) => resolve(result),
    };
    return query;
  };
  return {
    supabase: {
      from,
      rpc: mock.rpc,
      auth: {
        getUser: async () => ({
          data: { user: mock.userId ? { id: mock.userId, user_metadata: {} } : null },
          error: null,
        }),
        onAuthStateChange: (listener: Listener) => {
          mock.listeners.push(listener);
          return { data: { subscription: { unsubscribe: () => {} } } };
        },
      },
    },
  };
});

vi.mock('@/components/crm/monitor-settings', () => ({ MonitorSettings: () => null })); // Tiene sus propias pruebas.
vi.mock("@/lib/admin.functions", () => ({
  saveOrgSettings: mock.save,
  getRetention: async () => ({ ok: true, data: { days: 400, count: 0 } }),
  purgeOldChats: vi.fn(),
  countCustomers: async () => ({ ok: true, data: { count: 0 } }),
  resetCustomers: vi.fn(),
}));

import { Settings } from "@/components/crm/settings";
import { AuthProvider, useAuth } from "@/lib/crm/auth";

const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
// Dos pasos: React pinta primero el estado intermedio (carga) y luego el final.
async function emit(event: string, id: string) {
  await act(async () => mock.listeners.at(-1)?.(event, { user: { id } }));
  await wait(0);
  await wait(30);
}

beforeEach(() => {
  mock.userId = "user-1";
  mock.listeners.length = 0;
  mock.save.mockReset().mockResolvedValue({ ok: true, data: null });
  // Con una pequeña demora, como en la red, para que se note si la pantalla se desmonta.
  mock.rpc.mockReset().mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { data: "org-1", error: null };
  });
});

describe("Sesión", () => {
  function Screen() {
    const { user, profileReady } = useAuth();
    return profileReady ? <textarea aria-label={`Texto de ${user?.id}`} /> : <p>Cargando</p>;
  }

  it("conserva lo escrito al volver a la pestaña y recarga si cambia el usuario", async () => {
    render(
      <AuthProvider>
        <Screen />
      </AuthProvider>,
    );
    const box = await screen.findByLabelText("Texto de user-1");
    fireEvent.change(box, { target: { value: "Respuesta a medias" } });

    await emit("SIGNED_IN", "user-1");
    await emit("TOKEN_REFRESHED", "user-1");
    expect(screen.getByLabelText("Texto de user-1")).toBe(box);
    expect(box).toHaveValue("Respuesta a medias");
    expect(mock.rpc).toHaveBeenCalledTimes(1);

    mock.userId = "user-2";
    await emit("SIGNED_IN", "user-2");
    expect(await screen.findByLabelText("Texto de user-2")).toHaveValue("");
    expect(mock.rpc).toHaveBeenCalledTimes(2);
  });
});

describe("Al entrar", () => {
  it("nunca cree que falta iniciar sesión mientras llega el usuario", async () => {
    const seen: string[] = [];
    function State() {
      const { user, ready, profileReady } = useAuth();
      seen.push(!ready ? "carga" : !user ? "sin sesión" : profileReady ? "dentro" : "carga");
      return null;
    }
    mock.userId = "";
    render(<AuthProvider><State /></AuthProvider>);
    await wait(30);
    expect(seen.at(-1)).toBe("sin sesión");
    seen.length = 0;
    mock.userId = "user-1";
    await emit("SIGNED_IN", "user-1");
    expect(seen).not.toContain("sin sesión");
    expect(seen.at(-1)).toBe("dentro");
  });

  it("los avisos repetidos no reinician la carga, y uno de otro usuario sí", async () => {
    render(<AuthProvider><p /></AuthProvider>);
    await act(async () => { for (let i = 0; i < 3; i++) { mock.listeners.at(-1)?.("SIGNED_IN", { user: { id: "user-1" } }); await Promise.resolve(); } });
    await wait(30);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    mock.userId = "user-2";
    await emit("SIGNED_IN", "user-2");
    expect(mock.rpc).toHaveBeenCalledTimes(2);
  });
});

describe("Configuración", () => {
  it("bloquea Guardar hasta cargar y conserva el valor que no se editó", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <Settings />
        </AuthProvider>
      </QueryClientProvider>,
    );
    await screen.findByText("Configuración");
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull();

    await waitFor(() => {
      mock.releaseSettings();
      expect(screen.getByLabelText("Límite de respuesta (SLA)")).toHaveValue(42);
    });
    fireEvent.change(screen.getByLabelText("Límite de respuesta (SLA)"), { target: { value: "30" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledTimes(1));
    expect(mock.save.mock.calls[0]![0]).toMatchObject({
      data: {
        start: "08:00",
        end: "19:00",
        days: [0, 5],
        sla: 30,
        cold: 72,
        waitMinutes: 20,
        repeatMinutes: 30,
        retentionDays: 400,
      },
    });
  });
});
