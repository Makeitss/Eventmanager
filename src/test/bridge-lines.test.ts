import { describe, expect, it } from 'vitest';
import { bridgeLineId, freeBridgeId } from '@/lib/bridge.server';

describe('códigos de línea en el puente', () => {
  it('usa el primer nombre, en minúsculas y sin tildes', () => {
    expect(bridgeLineId({ bridge_session_id: null, display_name: 'Ángela · Ventas' })).toBe('angela');
    expect(bridgeLineId({ bridge_session_id: 'nick', display_name: 'Otro' })).toBe('nick');
  });
  it('no repite un código ya usado', () => {
    expect(freeBridgeId('Daniel Pérez', [])).toBe('daniel');
    expect(freeBridgeId('Daniel Ruiz', ['daniel', 'daniel-2'])).toBe('daniel-3');
    expect(freeBridgeId('#%', [])).toBe('linea');
    expect(freeBridgeId('a'.repeat(40), [])).toHaveLength(28);
  });
});
