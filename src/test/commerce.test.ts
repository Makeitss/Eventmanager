import { expect, it } from "vitest";

import { contactInput, fromLocalInput, mayChangeStage, mayChangeTask, mayEditCall, mayReassign, parseList, stageInput, teammates, toLocalInput } from "@/lib/commerce";
import { canSend } from "@/lib/send";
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

const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const respi = "33333333-3333-4333-8333-333333333333";

it("un asesor no le quita el chat a otra persona; sí toma uno libre o uno de Respi", () => {
  const advisor = { id: me, manager: false };
  expect(mayReassign(other, advisor)).toBe(false);
  expect(mayReassign(null, advisor)).toBe(true);
  expect(mayReassign(me, advisor)).toBe(true);
  expect(mayReassign(respi, advisor, respi)).toBe(true);
  expect(mayReassign(other, advisor, respi)).toBe(false);
  expect(mayReassign(other, { id: me, manager: true })).toBe(true);
});

it("un seguimiento lo cambia quien lo tiene o un administrador, no un supervisor", () => {
  expect(mayChangeTask(me, { id: me, admin: false })).toBe(true);
  expect(mayChangeTask(other, { id: me, admin: false })).toBe(false);
  expect(mayChangeTask(null, { id: me, admin: false })).toBe(false);
  expect(mayChangeTask(other, { id: me, admin: true })).toBe(true);
});

it("una llamada registrada por otra persona solo la corrige un administrador", () => {
  expect(mayEditCall(other, { id: me, admin: false })).toBe(false);
  expect(mayEditCall(me, { id: me, admin: false })).toBe(true);
  expect(mayEditCall(null, { id: me, admin: false })).toBe(true); // Llegó por WhatsApp y nadie la ha completado.
  expect(mayEditCall(other, { id: me, admin: true })).toBe(true);
});

it("el supervisor solo lee: no envía mensajes", () => {
  expect(canSend({ manager: true, admin: false })).toBe(false);
  expect(canSend({ manager: true, admin: true })).toBe(true);
  expect(canSend({ manager: false, admin: false })).toBe(true);
});

it("la etapa de un chat no la cambia un compañero que solo lo ve", () => {
  const advisor = { id: me, manager: false };
  expect(mayChangeStage(other, advisor)).toBe(false);
  expect(mayChangeStage(me, advisor)).toBe(true);
  expect(mayChangeStage(null, advisor)).toBe(true);
  expect(mayChangeStage(respi, advisor, respi)).toBe(true);
  expect(mayChangeStage(other, { id: me, manager: true })).toBe(true);
});

it("un asesor solo recibe los nombres de quienes atienden sus líneas", () => {
  const admin = "44444444-4444-4444-8444-444444444444";
  const stranger = "55555555-5555-4555-8555-555555555555";
  const known = teammates(me, [{ advisor_id: other }, { advisor_id: null }], [{ user_id: respi }], [{ user_id: admin }]);
  expect([...known].sort()).toEqual([me, other, respi, admin].sort());
  expect(known.has(stranger)).toBe(false);
  expect([...teammates(me, [], [], [])]).toEqual([me]);
});
