import { expect, it } from "vitest";

import { exportInput, rangeInput, settingsInput } from "@/lib/admin";
import { lineTrouble, nextAlert, overdue } from "@/lib/crm/alerts";
import type { Conversation } from "@/lib/crm/models";
import { readFile } from "@/lib/crm/read-sheet";
import { toCsv, toXlsx } from "@/lib/crm/write-sheet";
import { buildReport, type ReportChat } from "@/lib/report";

const line = "7b0a8f6e-3c1d-4e2a-9f5b-1a2b3c4d5e6f";
const chat = (change: Partial<ReportChat>): ReportChat => ({
  lineId: "a",
  stage: "Cotizado",
  topic: "iPhone",
  firstT: null,
  unread: 0,
  waiting: false,
  cold: false,
  wholesale: false,
  metrics: {},
  ...change,
});

it("suma el periodo con la hora de Colombia y pondera los promedios", () => {
  const start = "2026-12-14T05:00:00.000Z";
  const end = "2026-12-15T05:00:00.000Z";
  const r = buildReport(
    [
      chat({
        firstT: "2026-12-15T04:30:00Z", // 11:30 p. m. del 14 en Bogotá.
        waiting: true,
        metrics: { first_response_sec: 60, avg_response_sec: 100, n_responses: 3, sla_breaches: 2 },
      }),
      chat({
        lineId: "b",
        firstT: "2026-12-14T04:59:00Z", // Todavía era el 13.
        stage: "Perdido",
        topic: null,
        metrics: { first_response_sec: null, avg_response_sec: 500, n_responses: 1 },
      }),
    ],
    [
      { chatId: "1", lineId: "a", t: "2026-12-14T15:05:00Z", fromMe: true, human: true },
      { chatId: "1", lineId: "a", t: "2026-12-14T15:50:00Z", fromMe: true, human: true },
      { chatId: "2", lineId: "b", t: "2026-12-14T15:50:00Z", fromMe: true, human: false },
      { chatId: "2", lineId: "b", t: "2026-12-14T15:51:00Z", fromMe: false, human: false },
    ],
    ["a", "b", "c"],
    start,
    end,
  );
  expect(r.total).toMatchObject({ chats: 2, fresh: 1, waiting: 1, breaches: 2, sent: 3, received: 1 });
  expect([r.total.firstResponse, r.total.response]).toEqual([60, 200]);
  expect(r.freshByHour[23]).toBe(1);
  expect(r.answeredByHour[10]).toBe(1); // Dos mensajes en la misma hora son un solo chat respondido.
  expect(r.answeredByHour.reduce((a, b) => a + b, 0)).toBe(1);
  expect(r.lines["c"]).toMatchObject({ chats: 0, firstResponse: null });
  expect(r.topics).toEqual([["iPhone", 1]]);
});

it("valida el periodo, el horario y la línea de los mensajes", () => {
  const range = (from: string, to: string) => rangeInput.safeParse({ from, to, lineId: null }).success;
  expect([range("2026-12-01", "2026-12-31"), range("2026-12-01", "2027-01-01")]).toEqual([true, false]);
  expect([range("2026-12-02", "2026-12-01"), range("hoy", "2026-12-01")]).toEqual([false, false]);
  const messages = (lineId: string | null) =>
    exportInput.safeParse({ kind: "mensajes", range: { from: "2026-12-01", to: "2026-12-02", lineId } }).success;
  expect([messages(null), messages(line)]).toEqual([false, true]);
  const good = { start: "09:00", end: "18:00", days: [5, 0, 0], sla: 15, cold: 24, waitMinutes: 15, repeatMinutes: 30, retentionDays: 730 };
  expect(settingsInput.parse(good).days).toEqual([0, 5]);
  expect(settingsInput.safeParse({ ...good, end: "08:00" }).success).toBe(false);
  expect(settingsInput.safeParse({ ...good, days: [] }).success).toBe(false);
  expect(settingsInput.safeParse({ ...good, sla: NaN }).success).toBe(false);
});

it("avisa al pasar el límite, repite a su tiempo y olvida a quien ya recibió respuesta", () => {
  const now = Date.parse("2026-12-14T15:00:00Z");
  const base: Conversation = {
    id: "base", lineId: "linea", contactId: "contacto", assignedTo: null,
    manualStage: false, priority: null, doNotContact: false, name: "Cliente",
    phone: "", email: null, city: "", advisor: "", stage: "Cotizado",
    stageEvidence: null, summary: null, products: [], models: [], payments: [],
    prices: [], preview: "", time: "", unread: 0, waiting: false, minutes: 0,
    temperature: null, byAi: false, review: null, ad: null, wholesale: false, cold: false, score: null, tags: [],
  };
  const waiting = (id: string, minutes: number, hoursAgo: number) => ({ ...base, id, waiting: true, minutes, waitingSince: new Date(now - hoursAgo * 3_600_000).toISOString() });
  const rules = { enabled: true, onlyBusinessHours: true, waitMinutes: 15, repeatMinutes: 30, ignoreAfterHours: 48, staleLineMinutes: 30 };
  const list = [waiting("poco", 14, 1), waiting("justo", 15, 1), waiting("mucho", 90, 2), waiting("viejo", 900, 49)];
  expect(overdue(list, rules, now).map((c) => c.id)).toEqual(["mucho", "justo"]);

  const first = nextAlert(["a"], {}, 30, now);
  expect(first.due).toBe(true);
  expect(nextAlert(["a"], first.told, 30, now + 10 * 60_000)).toEqual({ due: false, told: first.told });
  expect(nextAlert(["a", "b"], first.told, 30, now + 60_000).due).toBe(true);
  expect(nextAlert(["a"], first.told, 30, now + 30 * 60_000).due).toBe(true);
  expect(nextAlert([], first.told, 30, now + 60_000)).toEqual({ due: false, told: {} });

  const beat = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  expect(lineTrouble({ status: "online", lastBeat: beat(5) }, 30, now)).toBeNull();
  expect(lineTrouble({ status: "pending_qr", lastBeat: null }, 30, now)).toBeNull();
  expect(lineTrouble({ status: "online", lastBeat: beat(31) }, 30, now)).toContain("puente");
  expect(lineTrouble({ status: "logged_out", lastBeat: beat(1) }, 30, now)).toContain("QR");
});

it("crea un Excel que se puede volver a leer, sin ejecutar lo que escribió el cliente", async () => {
  const rows = [
    ["Nombre", "Mensaje", "Total"],
    ["Ana <3 & «Luis»", '=HYPERLINK("http://malo")', 12],
    ["Emoji 👋 \u0007", null, 0],
  ];
  const bytes = toXlsx([
    { name: "Daniel/Ventas: diciembre de este año", rows, choices: { 1: ["Sí", "No"] } },
    { name: "Daniel/Ventas: diciembre de este otro", rows: [["Solo"]] },
  ]);
  const content = new TextDecoder().decode(bytes);
  expect(content).not.toContain("<f>");
  const file = { name: "x.xlsx", size: bytes.length, arrayBuffer: async () => bytes.buffer } as unknown as File;
  const read = await readFile(file);
  if (!("tables" in read)) throw new Error("No es una tabla");
  expect(read.tables[0]!.rows).toEqual([
    ["Nombre", "Mensaje", "Total"],
    ["Ana <3 & «Luis»", '=HYPERLINK("http://malo")', "12"],
    ["Emoji 👋", "", "0"],
  ]);
  expect(new Set(read.tables.map((t) => t.name)).size).toBe(2);
  expect(read.tables.every((t) => t.name.length <= 31)).toBe(true);

  const csv = toCsv([["=1+1", "+573001112233", "-Ana", 'dice "hola", sí']]);
  expect(csv).toBe(`﻿'=1+1,+573001112233,'-Ana,"dice ""hola"", sí"`);
});
