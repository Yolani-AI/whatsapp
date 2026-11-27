import { describe, expect, it } from 'vitest';
import {
  detectOutage,
  ERROR_CATALOG,
  explainError,
  getErrorInfo,
  isOutsideWindowError,
  phoneNumberStatusOutage,
} from '../src/errors';

function axiosError(status: number, error?: Record<string, unknown>) {
  return Object.assign(new Error('Request failed'), { response: { status, data: error ? { error } : {} } });
}

describe('detectOutage', () => {
  it.each([
    [190, 'auth'],
    [10, 'auth'],
    [200, 'auth'],
    [299, 'auth'],
    [3, 'auth'],
    [131005, 'auth'],
    [133010, 'phone-number'],
    [131045, 'phone-number'],
    [131031, 'account'],
    [368, 'account'],
  ])('%s deja el número sin servicio (%s)', (code, kind) => {
    expect(detectOutage({ code, message: 'x' })?.kind).toBe(kind);
  });

  it.each([131042, 131056, 131026, 131047, 131049, 130472, 131053, 131009, 131000, 2, 4, 80007, 130429, 131048, 131037, 100])(
    '%s NO es una caída del número',
    (code) => {
      expect(detectOutage({ code, message: 'x' })).toBeNull();
    },
  );

  it('100 con subcódigo 33: el phone_number_id ya no existe para el token', () => {
    expect(detectOutage({ code: 100, error_subcode: 33 })).toMatchObject({ kind: 'phone-number', code: '100/33' });
  });

  it('100 con «Unsupported … post»: al token le quitaron la WABA', () => {
    expect(detectOutage({ code: 100, message: 'Unsupported request - method type: post' })?.code).toBe('100/unsupported');
    expect(detectOutage({ code: 100, message: 'Unsupported post request. Object with ID ...' })?.kind).toBe('phone-number');
    expect(detectOutage({ code: 100, message: '(#100) Invalid parameter' })).toBeNull();
  });

  it('lee errores de axios, cuerpos de respuesta y statuses[].errors', () => {
    expect(detectOutage(axiosError(401, { code: 190, error_subcode: 463 }))?.kind).toBe('auth');
    expect(detectOutage({ error: { code: 131031 } })?.kind).toBe('account');
    expect(detectOutage([{ code: 133010, title: 'x' }])?.kind).toBe('phone-number');
  });

  it('un 401 sin cuerpo es token; red, timeout o 5xx no abren nada', () => {
    expect(detectOutage(axiosError(401))?.code).toBe('http_401');
    expect(detectOutage(axiosError(503))).toBeNull();
    expect(detectOutage(new Error('ETIMEDOUT'))).toBeNull();
  });

  it('recorta el detalle de Meta a 300 caracteres', () => {
    expect(detectOutage({ code: 190, error_data: { details: 'x'.repeat(500) } })?.detail).toHaveLength(300);
  });
});

describe('phoneNumberStatusOutage', () => {
  it('solo BANNED, DELETED y DISCONNECTED dejan el número sin servicio', () => {
    expect(phoneNumberStatusOutage('BANNED')?.kind).toBe('account');
    expect(phoneNumberStatusOutage('deleted')?.kind).toBe('phone-number');
    for (const s of ['CONNECTED', 'FLAGGED', 'RATE_LIMITED', 'RESTRICTED', 'PENDING', null]) {
      expect(phoneNumberStatusOutage(s)).toBeNull();
    }
  });
});

describe('explainError', () => {
  it('131026 es del destinatario, no de la ventana', () => {
    const e = explainError([{ code: 131026 }]);
    expect(e.category).toBe('recipient');
    expect(e.retry).toBe('never');
    expect(isOutsideWindowError({ code: 131026 })).toBe(false);
  });

  it('131042 es facturación y no caída', () => {
    const e = explainError({ code: '131042' }, 'en');
    expect(e.category).toBe('billing');
    expect(e.outage).toBe(false);
    expect(e.action).toMatch(/Billing/);
  });

  it('el 100 de token sin WABA se explica como caída del número', () => {
    const e = explainError(axiosError(400, { code: 100, message: 'Unsupported post request.' }));
    expect(e.outage).toBe(true);
    expect(e.category).toBe('phone-number');
  });

  it('un 5xx sin código es pasajero; un código desconocido no se reintenta', () => {
    expect(explainError(axiosError(502)).retry).toBe('backoff');
    const e = explainError({ code: 999999, message: 'algo nuevo' });
    expect(e.category).toBe('unknown');
    expect(e.metaDetail).toBe('algo nuevo');
  });
});

describe('isOutsideWindowError', () => {
  it('WhatsApp: 131047', () => {
    expect(isOutsideWindowError({ code: 131047 })).toBe(true);
  });

  it('Messenger e Instagram: 10 con subcódigo 2534022, que en WhatsApp es permiso', () => {
    expect(isOutsideWindowError({ code: 10, error_subcode: 2534022 }, 'instagram')).toBe(true);
    expect(isOutsideWindowError({ code: 10, message: 'This message is sent outside of allowed window' }, 'messenger')).toBe(true);
    expect(isOutsideWindowError({ code: 10, error_subcode: 2534022 }, 'whatsapp')).toBe(false);
  });
});

describe('ERROR_CATALOG', () => {
  it('sin códigos repetidos', () => {
    const codes = ERROR_CATALOG.map((e) => e.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('cada entrada trae los dos idiomas, y las de producción su fecha', () => {
    for (const e of ERROR_CATALOG) {
      expect(e.explanation.es && e.explanation.en && e.action.es && e.action.en, String(e.code)).toBeTruthy();
      if (e.notes) expect(e.notes.es && e.notes.en, String(e.code)).toBeTruthy();
      if (e.source === 'production') expect(e.verifiedAt, String(e.code)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      else expect(e.verifiedAt, String(e.code)).toBeUndefined();
    }
  });

  it('una caída siempre es de token, número o cuenta', () => {
    for (const e of ERROR_CATALOG.filter((x) => x.outage)) {
      expect(['auth', 'phone-number', 'account']).toContain(e.category);
    }
  });

  it('el rango 200-299 comparte entrada', () => {
    expect(getErrorInfo(250)?.code).toBe(200);
    expect(getErrorInfo('abc')).toBeUndefined();
  });
});
