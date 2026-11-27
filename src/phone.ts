/**
 * Teléfonos para WhatsApp: E.164, `wa_id` y cómo reconocer que dos formatos
 * son el mismo cliente.
 *
 * El problema de fondo es México. Durante años el formato internacional de un
 * móvil mexicano llevó un «1» después del código de país (`52 1 XXXXXXXXXX`).
 * Desde 2019 el E.164 vigente es `52 + 10 dígitos`, y libphonenumber marca el
 * formato viejo como inválido en vez de corregirlo. Pero WhatsApp **sigue
 * entregando el formato viejo** como `wa_id` en los webhooks: en una base de
 * producción con ~33,500 contactos mexicanos, 32,980 llegaron con `521…` y
 * solo 519 con `52…` (medido el 2026-09-10).
 *
 * Si guardas el número como lo escribe una persona («55 1234 5678») y casas el
 * entrante por `wa_id`, el mismo cliente queda partido en dos contactos con
 * dos historiales. Este módulo hace que todos los formatos converjan.
 */

import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export type { CountryCode };

/** Filtro laxo para descartar entradas que claramente no son teléfonos. */
const LOOSE_PHONE_RE = /^\+?[0-9\s().-]{7,20}$/;

/** Un `wa_id` que es número de teléfono (no grupo, no LID, no BSUID). */
const PHONE_WA_ID_RE = /^[0-9]{10,15}$/;

/**
 * Quita el «1» móvil viejo de México: `521XXXXXXXXXX` → `52XXXXXXXXXX`.
 *
 * Es seguro: no existe el código de país 521, y un número mexicano de 13
 * dígitos solo puede ser el formato viejo (52 + 1 + 10). Recibe y devuelve
 * solo dígitos.
 */
export function stripMexicanLegacyOne(digits: string): string {
  if (digits.length === 13 && digits.startsWith('521')) return `52${digits.slice(3)}`;
  return digits;
}

export interface NormalizeOptions {
  /**
   * País que se asume cuando el número viene sin `+`. Sin él, un número sin
   * `+` solo se acepta si ya trae su código de país («5215512345678»).
   */
  defaultCountry?: CountryCode;
  /**
   * Con `true`, devuelve `null` si libphonenumber no valida el número. Por
   * omisión es `false`: un número que parece teléfono pero la librería no
   * reconoce con certeza se devuelve saneado (`+` y dígitos), para no
   * descartar destinos legítimos. Úsalo en `true` para formularios.
   */
  strict?: boolean;
}

/**
 * Normaliza un teléfono a E.164 (`+525512345678`).
 *
 * - Con `+`, deduce el país del propio número y no usa `defaultCountry`.
 * - Corrige el «1» viejo de México: `+5215512345678` → `+525512345678`.
 * - Devuelve `null` si la entrada no parece un teléfono.
 *
 * @example
 * normalizeE164('55 1234 5678', { defaultCountry: 'MX' }) // '+525512345678'
 * normalizeE164('+52 1 55 1234 5678')                      // '+525512345678'
 * normalizeE164('5215512345678')                           // '+525512345678'
 */
export function normalizeE164(raw: unknown, options: NormalizeOptions = {}): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!LOOSE_PHONE_RE.test(trimmed)) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  const fixedDigits = stripMexicanLegacyOne(digits);

  // Candidatos en orden de preferencia. Con `+` se ignora el país por defecto.
  const candidates: Array<{ value: string; country?: CountryCode }> = [];
  if (!hasPlus && options.defaultCountry) {
    candidates.push({ value: trimmed, country: options.defaultCountry });
  }
  candidates.push({ value: `+${digits}` });
  if (fixedDigits !== digits) candidates.push({ value: `+${fixedDigits}` });

  for (const candidate of candidates) {
    try {
      const parsed = parsePhoneNumberFromString(candidate.value, candidate.country);
      if (parsed?.isValid()) return parsed.number;
    } catch {
      // libphonenumber lanza con entradas muy raras: se prueba el siguiente.
    }
  }

  if (options.strict) return null;
  const fallback = `+${fixedDigits}`;
  return fallback.length >= 8 ? fallback : null;
}

/**
 * El `wa_id` con el que WhatsApp identifica ese número en los webhooks.
 *
 * Para México agrega el «1» viejo (`+525512345678` → `5215512345678`), porque
 * así lo sigue mandando WhatsApp. El resto de los países van tal cual, solo
 * dígitos. Úsalo para buscar el contacto de un mensaje entrante.
 */
export function toWaId(e164: string): string {
  const digits = String(e164 ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('52')) return `521${digits.slice(2)}`;
  return digits;
}

/**
 * El E.164 de un `wa_id` de teléfono (`5215512345678` → `+525512345678`).
 * Devuelve `null` si el `wa_id` no es un número (grupo, LID, BSUID).
 */
export function waIdToE164(waId: string): string | null {
  const value = String(waId ?? '').trim();
  if (!isPhoneWaId(value)) return null;
  return normalizeE164(`+${value}`);
}

/**
 * ¿Este `wa_id` es un número de teléfono? Los hay que no lo son: grupos
 * (`…@g.us`), identificadores LID de WhatsApp Web y BSUID (`MX.AbC…`). No los
 * compares como teléfonos.
 */
export function isPhoneWaId(waId: unknown): boolean {
  return typeof waId === 'string' && PHONE_WA_ID_RE.test(waId.trim());
}

/**
 * ¿Son el mismo número? Compara el E.164 normalizado, así que
 * «55-1234-5678», «+52 1 55 1234 5678» y el `wa_id` `5215512345678` son el
 * mismo si `defaultCountry` es `'MX'`.
 *
 * Prefiere esto sobre `phoneMatchKey` siempre que tengas los dos números a la
 * mano: compara el número completo, con su país.
 */
export function isSamePhone(a: unknown, b: unknown, options: NormalizeOptions = {}): boolean {
  const left = normalizeE164(a, options);
  const right = normalizeE164(b, options);
  return left !== null && left === right;
}

/** Dígitos que usa `phoneMatchKey`. */
export const PHONE_MATCH_DIGITS = 10;

/**
 * Clave para BUSCAR un contacto por teléfono en una base: los últimos 10
 * dígitos, o `null` si la entrada no es un número completo.
 *
 * Sirve cuando la columna guarda formatos mezclados y no puedes normalizarlos
 * todos: «+52 1 55 1234 5678», «55-1234-5678» y `5215512345678` dan la misma
 * clave. Dos reglas que salen de bugs reales:
 *
 * - Con menos de 10 dígitos no identifica a nadie. Comparar «1» o «+» como
 *   subcadena (`LIKE '%1%'`) casaba con cualquier contacto.
 * - Con más de 15 ya no es un E.164.
 *
 * Es una clave de búsqueda, no una identidad: dos números de países distintos
 * pueden compartir los últimos 10 dígitos. Confirma con `isSamePhone`.
 */
export function phoneMatchKey(raw: unknown): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length < PHONE_MATCH_DIGITS || digits.length > 15) return null;
  return digits.slice(-PHONE_MATCH_DIGITS);
}
