import { describe, expect, it } from "vitest";

import { analyze, businessSeconds, DEFAULT_CONFIG, type Msg } from "@/lib/analysis/rules";
import { formatPhone } from "@/lib/crm/data";
import { batchEvent, messageEvent } from "@/lib/ingest.server";

// Lunes 14 de diciembre de 2026, 10:00 en Colombia.
const monday = Date.parse("2026-12-14T15:00:00Z") / 1000;
const says = (body: string, minute: number, from_me = false): Msg => ({
  t: monday + minute * 60,
  from_me,
  type: "chat",
  body,
});
const run = (...messages: Msg[]) => analyze(messages, {}, DEFAULT_CONFIG, monday + 60 * 60);

describe("Análisis por reglas", () => {
  it("detecta producto, precio, pago, ciudad y espera", () => {
    const a = run(
      says("Hola, busco un iPhone 16 Pro. Soy de Cali", 0),
      says("El iPhone 16 Pro está en $4.800.000", 5, true),
      says("¿Puedo pagar con Addi?", 10),
    );
    expect(a).toMatchObject({
      stage: "Cotizado",
      models: ["iPhone 16 Pro"],
      prices: [4800000],
      payments: ["Addi"],
      cities: ["Cali"],
      waiting: true,
      waiting_sec: 50 * 60,
    });
  });

  it("no toma una invitación como visita agendada", () => {
    const ask: Msg = { t: monday, from_me: false, type: "chat", body: "¿Qué precio tiene?" };
    const invite: Msg = { t: monday + 60, from_me: true, type: "chat", body: "Está en $4.800.000. ¿Te gustaría pasar por la tienda para verlo?" };
    expect(run(ask, invite).stage).toBe("Cotizado");
    expect(run(ask, invite, { t: monday + 120, from_me: false, type: "chat", body: "Sí, paso mañana por la tienda" }).stage).toBe("Visita agendada");
  });
  it("no deja esperando a quien solo se despide", () => {
    const a = run(says("¿Abren hoy?", 0), says("Sí, hasta las 6", 5, true), says("Gracias 👍", 6));
    expect(a.waiting).toBe(false);
  });

  it("cuenta la espera solo en horario laboral", () => {
    const friday = Date.parse("2026-12-11T22:50:00Z") / 1000; // viernes 5:50 p. m.
    expect(businessSeconds(friday, monday, DEFAULT_CONFIG)).toBe(70 * 60);
  });
});

describe("Contrato con el puente", () => {
  const event = {
    chat_id: "573001112233@s.whatsapp.net",
    phone: "573001112233",
    message: { id: "A1", t: monday, from_me: false, type: "chat", body: "hola" },
  };
  it("acepta un mensaje y un número oculto, y rechaza datos inválidos", () => {
    expect(messageEvent.safeParse(event).success).toBe(true);
    expect(messageEvent.safeParse({ ...event, chat_id: "99@lid", phone: null }).success).toBe(true);
    expect(messageEvent.safeParse({ ...event, phone: "99@lid" }).success).toBe(false);
    expect(messageEvent.safeParse({ ...event, message: { ...event.message, t: 0 } }).success).toBe(
      false,
    );
    expect(batchEvent.parse({ chats: [{ ...event, messages: [event.message] }] }).partial).toBe(
      true,
    );
  });
});

it("muestra los números con indicativo", () => {
  expect(formatPhone("3001112233")).toBe("+57 300 111 2233");
  expect(formatPhone("573001112233")).toBe("+57 300 111 2233");
  expect(formatPhone("14155550100")).toBe("+14155550100");
  expect(formatPhone(null)).toBe("Oculto por WhatsApp");
});
