import { describe, expect, it, vi } from "vitest";

import { createMember, removeLine, requireAdmin, temporaryPassword, updateMember } from "@/lib/team.server";
import { lineInput, memberInput } from "@/lib/team";

type Client = Parameters<typeof createMember>[0];
const actor = { id: "admin-1", org: "org-1" };
const person = { name: "Ana", role: "advisor" as const, lineIds: [] };

describe("Equipo", () => {
  it("solo deja pasar a un administrador activo", async () => {
    const caller = (org: string | null, admin: boolean) =>
      ({
        rpc: async (name: string) => ({ data: name === "current_org" ? org : admin, error: null }),
      }) as unknown as Client;
    await expect(requireAdmin(caller("org-1", true), "u")).resolves.toEqual({
      id: "u",
      org: "org-1",
    });
    await expect(requireAdmin(caller("org-1", false), "u")).rejects.toThrow(
      "Solo un administrador",
    );
    await expect(requireAdmin(caller(null, true), "u")).rejects.toThrow("Solo un administrador");
  });

  it("no deja que el administrador se quite su propio acceso", async () => {
    await expect(
      updateMember({} as Client, actor, { ...person, userId: actor.id, active: false }),
    ).rejects.toThrow("tu propia cuenta");
  });

  it("borra la cuenta si falla la creación del perfil", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deleteUser = vi.fn(async () => ({ error: null }));
    const admin = {
      from: () => ({
        insert: async () => ({ error: { message: "simulado" } }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }),
      auth: {
        admin: {
          createUser: async () => ({ data: { user: { id: "new-1" } }, error: null }),
          deleteUser,
        },
      },
    } as unknown as Client;
    await expect(createMember(admin, actor, { ...person, username: "ana" })).rejects.toThrow(
      "perfil",
    );
    expect(deleteUser).toHaveBeenCalledWith("new-1");
  });

  it("acepta una línea real con indicativo y rechaza números incompletos", () => {
    const valid = (phone: string) => lineInput.safeParse({ name: "Ventas", phone, advisorId: null }).success;
    expect(valid("573001112233")).toBe(true);
    expect(valid("300111")).toBe(false);
    expect(valid("+57 300 111 2233")).toBe(false);
  });

  it("genera contraseñas distintas y valida el usuario", () => {
    expect(temporaryPassword()).not.toBe(temporaryPassword());
    const valid = (username: string) => memberInput.safeParse({ ...person, username }).success;
    expect(valid("SofiaAlvagara")).toBe(true);
    expect(valid("sofía prueba")).toBe(false);
    expect(valid("a@b.com")).toBe(false);
  });
});

describe("Eliminar una línea", () => {
  it("no la elimina si el puente no confirma el cierre de sesión, y nunca borra chats ni clientes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("BRIDGE_URL", "https://bridge.example.test");
    vi.stubEnv("BRIDGE_API_KEY", "test-key");
    const answers = [new Response("caído", { status: 502 }), new Response("{}", { status: 200 }), new Response("{}", { status: 200 })];
    vi.stubGlobal("fetch", vi.fn(async () => answers.shift()!));
    const calls: string[] = [];
    const table = (name: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is"]) q[m] = () => q;
      q["maybeSingle"] = async () => ({ data: { id: "l1", display_name: "Nick", bridge_session_id: "nick" }, error: null });
      for (const m of ["update", "delete", "insert"]) q[m] = () => { calls.push(`${name}.${m}`); return q; };
      q["then"] = (done: (v: { error: null }) => unknown) => done({ error: null });
      return q;
    };
    const admin = { from: table } as unknown as Client;
    await expect(removeLine(admin, actor, "l1")).rejects.toThrow("no se eliminó");
    expect(calls).toEqual([]);
    await expect(removeLine(admin, actor, "l1")).resolves.toEqual({ bridgeProblem: null });
    expect(calls).toEqual(["conversations.update", "whatsapp_lines.update", "line_members.delete", "audit_log.insert"]);
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  });
});
