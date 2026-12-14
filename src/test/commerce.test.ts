import { expect, it } from "vitest";

import { contactInput, fromLocalInput, parseList, stageInput, toLocalInput } from "@/lib/commerce";
import { dueGroup } from "@/lib/crm/commerce";

const id = "7b0a8f6e-3c1d-4e2a-9f5b-1a2b3c4d5e6f";

it("limpia listas de etiquetas y ciudades", () => {
  expect(parseList(" VIP, iPhone,, vip ,")).toEqual(["VIP", "iPhone"]);
  expect(parseList("")).toEqual([]);
});

it("solo acepta etapas del embudo y datos de contacto válidos", () => {
  const stage = (value: string | null) =>
    stageInput.safeParse({ conversationId: id, stage: value }).success;
  expect([stage("Cotizado"), stage(null), stage("Inventada")]).toEqual([true, true, false]);
  const email = (value: string) =>
    contactInput.safeParse({ contactId: id, email: value }).success;
  expect([email("a@b.co"), email(""), email("sin-arroba")]).toEqual([true, true, false]);
  expect(contactInput.safeParse({ contactId: id, name: " " }).success).toBe(false);
});

it("convierte y agrupa las fechas con la hora de Colombia", () => {
  expect(fromLocalInput("2026-12-14T09:00")).toBe("2026-12-14T14:00:00.000Z");
  expect(toLocalInput("2026-12-14T14:00:00.000Z")).toBe("2026-12-14T09:00");
  expect(fromLocalInput("")).toBeNull();
  const now = Date.parse("2026-12-15T01:00:00Z"); // 14 de diciembre, 8 p. m. en Bogotá.
  expect(dueGroup("2026-12-15T00:59:00Z", now)).toBe("Vencidos");
  expect(dueGroup("2026-12-15T04:30:00Z", now)).toBe("Hoy");
  expect(dueGroup("2026-12-15T05:30:00Z", now)).toBe("Próximos");
  expect(dueGroup(null, now)).toBe("Sin fecha");
});
