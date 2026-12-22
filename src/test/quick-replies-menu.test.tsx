// El menú de respuestas rápidas: busca y pone el texto en la caja, sin enviarlo.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { QuickRepliesMenu } from '@/components/crm/quick-replies-menu';

afterEach(cleanup);
it('busca por atajo y entrega el texto elegido', () => {
  Element.prototype.scrollIntoView ??= () => {}; globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
  const pick = vi.fn(), toggle = vi.fn();
  render(<QuickRepliesMenu open onOpenChange={toggle} onPick={pick}/>);
  fireEvent.change(screen.getByPlaceholderText('Buscar respuesta o atajo…'), { target: { value: 'contraentregamayorista' } });
  fireEvent.click(screen.getByText('¿Manejan pago contraentrega?'));
  expect(pick).toHaveBeenCalledWith(expect.stringMatching(/^No manejamos pago contraentrega/)); expect(toggle).toHaveBeenCalledWith(false);
  expect(screen.queryByText('Saludo inicial')).toBeNull();
});
