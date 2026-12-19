// Los botones de Respi en pantalla: piden confirmar, guardan lo correcto y solo los mueve un administrador.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const calls: [string, unknown][] = [];
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@/lib/ai.functions', () => { const f = (name: string, data: unknown = null) => async (x: { data: unknown }) => { calls.push([name, x.data]); return { ok: true, data }; }; return { saveRespiPower: f('power'), saveNightMode: f('night'), saveNightKey: f('key'), testNight: f('test', { reply: 'Estamos fuera de horario laboral.', need: 'un iPhone', byAi: true }) }; });
vi.mock('@/components/crm/training', () => ({ Section: (p: { title: string; hint: string; action?: unknown; children?: unknown }) => <section><h2>{p.title}</h2><p>{p.hint}</p>{p.action as never}{p.children as never}</section> }));
import { RespiSwitches } from '@/components/crm/respi-switches';

const L = '33333333-3333-4333-8333-333333333333', M = '44444444-4444-4444-8444-444444444444';
const data = (over: object = {}) => ({ canSetKey: true, off: false, alone: { lines: [{ lineId: L, handoffTo: M }] }, lines: [{ id: L, name: 'Tienda' }, { id: M, name: 'Otra' }], night: { enabled: false, lines: [], hasKey: false, closedNow: true, opens: 'mañana a las 9:00 a. m.', hours: 'lunes a sábado' }, ...over }) as never;
const save = async (r: Promise<{ ok: boolean }>) => (await r).ok;
afterEach(() => { cleanup(); calls.length = 0; });

describe('botones de Respi', () => {
  it('apagar pide confirmación y explica qué pasa', async () => {
    render(<RespiSwitches data={data()} save={save as never}/>);
    fireEvent.click(screen.getByRole('switch', { name: 'Respi encendida' })); expect(calls).toEqual([]); expect(screen.getByText(/Los mensajes siguen llegando: alguien/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' })); await waitFor(() => expect(calls).toEqual([['power', { on: false }]]));
  });
  it('el modo noche propone las líneas de Respi y se enciende con un clic', async () => {
    render(<RespiSwitches data={data()} save={save as never}/>);
    expect((screen.getByLabelText('Tienda') as HTMLInputElement).checked).toBe(true); expect((screen.getByLabelText('Otra') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('switch', { name: 'Modo noche' })); await waitFor(() => expect(calls).toEqual([['night', { enabled: true, lines: [L] }]]));
  });
  it('comprueba la clave antes de mandarla y muestra la prueba', async () => {
    render(<RespiSwitches data={data()} save={save as never}/>);
    const key = screen.getByLabelText('Clave del modo noche'); fireEvent.change(key, { target: { value: 'sk-123456789012345678901' } }); fireEvent.submit(key.closest('form')!); expect(screen.getByRole('alert').textContent).toMatch(/Groq/); expect(calls).toEqual([]);
    const test = screen.getByLabelText('Mensaje de prueba del modo noche'); fireEvent.change(test, { target: { value: 'busco un iPhone' } }); fireEvent.submit(test.closest('form')!); expect(await screen.findByText(/Quedaría anotado: un iPhone/)).toBeTruthy();
  });
  it('quien no es administrador solo los ve', () => {
    render(<RespiSwitches data={data({ canSetKey: false, off: true })} save={save as never}/>);
    for (const s of screen.getAllByRole('switch')) expect((s as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Clave del modo noche')).toBeNull(); expect(screen.getByText('Apagada')).toBeTruthy();
  });
});
