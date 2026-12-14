import { expect, it } from "vitest";

import { dayLabel } from "@/lib/crm/data";
import { MAX_TEXT, sendInput } from "@/lib/send";
import { whatsappId } from "@/lib/send.server";

const id = "7b0a8f6e-3c1d-4e2a-9f5b-1a2b3c4d5e6f";

it("calcula siempre el mismo identificador de WhatsApp para el mismo mensaje", async () => {
  const first = await whatsappId(id);
  expect(first).toMatch(/^3EB0[0-9A-F]{18}$/); // El puente solo acepta este formato.
  expect(await whatsappId(id)).toBe(first);
  expect(await whatsappId(id.replace("7", "8"))).not.toBe(first);
});

it("rechaza mensajes vacíos o demasiado largos", () => {
  const valid = (text: string) =>
    sendInput.safeParse({ conversationId: id, clientId: id, text }).success;
  expect(valid("Hola")).toBe(true);
  expect(valid("   ")).toBe(false);
  expect(valid("a".repeat(MAX_TEXT + 1))).toBe(false);
});

it("separa los días con la hora de Colombia", () => {
  const now = new Date("2026-12-12T03:00:00Z"); // 11 de diciembre, 10 p. m. en Bogotá.
  expect(dayLabel("2026-12-11T06:00:00Z", now)).toBe("Hoy");
  expect(dayLabel("2026-12-11T04:00:00Z", now)).toBe("Ayer");
  expect(dayLabel("2026-11-01T15:00:00Z", now)).toBe("1 de noviembre de 2026");
});
