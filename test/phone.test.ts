import { describe, expect, it } from 'vitest';
import {
  isPhoneWaId,
  isSamePhone,
  normalizeE164,
  phoneMatchKey,
  stripMexicanLegacyOne,
  toWaId,
  waIdToE164,
} from '../src/phone';

describe('normalizeE164', () => {
  it('todos los formatos de un móvil mexicano convergen', () => {
    const forms = ['55 1234 5678', '(55) 1234-5678', '+52 55 1234 5678', '+52 1 55 1234 5678', '5215512345678', '525512345678'];
    for (const f of forms) expect(normalizeE164(f, { defaultCountry: 'MX' })).toBe('+525512345678');
  });

  it('sin país por omisión, un número local no se adivina', () => {
    expect(normalizeE164('55 1234 5678', { strict: true })).toBeNull();
  });

  it('con + ignora el país por omisión', () => {
    expect(normalizeE164('+57 300 123 4567', { defaultCountry: 'MX' })).toBe('+573001234567');
  });

  it('descarta lo que no es teléfono', () => {
    for (const v of ['', 'hola', '123', null, undefined, 'abc-def-ghij']) expect(normalizeE164(v)).toBeNull();
  });

  it('strict devuelve null si libphonenumber no lo valida; sin strict lo sanea', () => {
    expect(normalizeE164('+99 123 456 789', { strict: true })).toBeNull();
    expect(normalizeE164('+99 123 456 789')).toBe('+99123456789');
  });
});

describe('wa_id', () => {
  it('toWaId agrega el 1 viejo solo a México', () => {
    expect(toWaId('+525512345678')).toBe('5215512345678');
    expect(toWaId('+573001234567')).toBe('573001234567');
  });

  it('ida y vuelta', () => {
    expect(waIdToE164(toWaId('+525512345678'))).toBe('+525512345678');
  });

  it('un wa_id que no es teléfono no se convierte', () => {
    expect(isPhoneWaId('120363025@g.us')).toBe(false);
    expect(isPhoneWaId('MX.AbC123')).toBe(false);
    expect(waIdToE164('MX.AbC123')).toBeNull();
  });

  it('stripMexicanLegacyOne no toca un número de otro tamaño', () => {
    expect(stripMexicanLegacyOne('521234')).toBe('521234');
  });
});

describe('isSamePhone y phoneMatchKey', () => {
  it('el wa_id viejo y el número escrito a mano son el mismo cliente', () => {
    expect(isSamePhone('5215512345678', '55-1234-5678', { defaultCountry: 'MX' })).toBe(true);
    expect(isSamePhone('+525512345678', '+573001234567')).toBe(false);
    expect(isSamePhone('hola', 'hola')).toBe(false);
  });

  it('la clave son los últimos 10 dígitos', () => {
    expect(phoneMatchKey('+52 1 55 1234 5678')).toBe('5512345678');
    expect(phoneMatchKey('55-1234-5678')).toBe('5512345678');
  });

  it('con menos de 10 dígitos no identifica a nadie (antes «1» casaba con cualquiera)', () => {
    expect(phoneMatchKey('1')).toBeNull();
    expect(phoneMatchKey('+')).toBeNull();
    expect(phoneMatchKey('123456789')).toBeNull();
  });

  it('con más de 15 dígitos ya no es E.164', () => {
    expect(phoneMatchKey('1234567890123456')).toBeNull();
  });
});
