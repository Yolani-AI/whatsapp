import { describe, expect, it } from 'vitest';
import { decideStatus, reduceStatuses, statusAdvancesSql } from '../src/status';
import { isWithinServiceWindow, requiredMessageKind, serviceWindowClosesAt } from '../src/window';
import { isBsuid, recipientFields } from '../src/recipient';

describe('acuses', () => {
  it('un delivered tardío no regresa un read', () => {
    expect(decideStatus('read', 'delivered').apply).toBe(false);
    expect(reduceStatuses(['sent', 'read', 'delivered'])).toBe('read');
  });

  it('failed y después delivered: sí llegó, y se borra el motivo', () => {
    expect(decideStatus('failed', 'delivered')).toEqual({ apply: true, clearError: true });
    expect(reduceStatuses(['sent', 'failed', 'delivered', 'read'])).toBe('read');
  });

  it('un sent tardío no tapa un failed', () => {
    expect(decideStatus('failed', 'sent').apply).toBe(false);
  });

  it('failed siempre se escribe', () => {
    expect(decideStatus('delivered', 'failed')).toEqual({ apply: true, clearError: false });
  });

  it('un estado desconocido se ignora; sin estado guardado cuenta como pending', () => {
    expect(decideStatus('sent', 'deleted').apply).toBe(false);
    expect(decideStatus(null, 'sent').apply).toBe(true);
  });

  it('la versión SQL usa la misma lista', () => {
    expect(statusAdvancesSql('status', '$1')).toContain("'pending','sent','failed','delivered','read','played'");
  });
});

describe('ventana de 24 h', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

  it('abierta a las 23 h, cerrada a las 24', () => {
    expect(isWithinServiceWindow(hoursAgo(23), { now })).toBe(true);
    expect(isWithinServiceWindow(hoursAgo(24), { now })).toBe(false);
  });

  it('a 4 minutos del cierre ya se trata como cerrada', () => {
    expect(isWithinServiceWindow(new Date(now.getTime() - (24 * 60 - 4) * 60_000), { now })).toBe(false);
    expect(isWithinServiceWindow(new Date(now.getTime() - (24 * 60 - 4) * 60_000), { now, safetyMarginMs: 0 })).toBe(true);
  });

  it('si el cliente nunca escribió no hay ventana', () => {
    expect(isWithinServiceWindow(null, { now })).toBe(false);
    expect(requiredMessageKind(undefined, { now })).toBe('template');
    expect(serviceWindowClosesAt(null)).toBeNull();
  });

  it('acepta texto ISO y una fecha futura cuenta como abierta', () => {
    expect(isWithinServiceWindow('2026-11-27T11:00:00Z', { now })).toBe(true);
    expect(isWithinServiceWindow(new Date(now.getTime() + 60_000), { now })).toBe(true);
    expect(isWithinServiceWindow('no es fecha', { now })).toBe(false);
  });
});

describe('destinatario', () => {
  it('BSUID va en recipient, teléfono en to; nunca los dos', () => {
    expect(recipientFields('MX.AbC123')).toEqual({ recipient: 'MX.AbC123' });
    expect(recipientFields('US.ENT.1181abc')).toEqual({ recipient: 'US.ENT.1181abc' });
    expect(recipientFields('+52 55 1234 5678')).toEqual({ to: '525512345678' });
  });

  it('isBsuid', () => {
    expect(isBsuid('MX.AbC123')).toBe(true);
    expect(isBsuid('mx.abc')).toBe(false);
    expect(isBsuid('5215512345678')).toBe(false);
  });
});
