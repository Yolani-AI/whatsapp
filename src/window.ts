/**
 * La ventana de servicio de 24 horas de WhatsApp Cloud API.
 *
 * Meta solo permite texto libre durante las 24 horas siguientes al último
 * mensaje QUE ESCRIBIÓ EL CLIENTE. Pasado ese plazo, solo sale una plantilla
 * aprobada; cualquier otra cosa se rechaza con el error 131047. Meta confirmó
 * el 2026-09-28 que la ventana sigue en 24 h.
 *
 * Tres errores comunes que este módulo evita:
 *
 * - Calcular desde tu último mensaje o desde el último mensaje de la
 *   conversación. Es desde el último mensaje DEL CLIENTE.
 * - Contar mensajes importados (historial al conectar un número, migraciones).
 *   Meta no los vio llegar por la API y no abren ventana: filtra antes.
 * - Mandar texto libre a segundos del límite. La cola tarda y el reloj de Meta
 *   no es el tuyo. Por eso hay un margen de 5 minutos: equivocarse de este
 *   lado cuesta una plantilla de más, que sí se entrega.
 *
 * Instagram y Messenger tienen su propia ventana y otro código de error (10,
 * subcódigo 2534022). WhatsApp Web no tiene ventana.
 */

/** 24 horas exactas, el plazo de Meta. */
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Margen por omisión antes del cierre. */
export const SERVICE_WINDOW_SAFETY_MARGIN_MS = 5 * 60 * 1000;

export interface WindowOptions {
  /** Ahora. Pásalo en pruebas. */
  now?: Date;
  /** Margen antes del cierre en el que la ventana ya se trata como cerrada. */
  safetyMarginMs?: number;
}

function toDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * ¿Puedo mandar texto libre? `lastInboundAt` es la fecha del último mensaje
 * que escribió el cliente; `null` si nunca escribió (no hay ventana).
 *
 * Un `lastInboundAt` en el futuro (reloj desfasado) cuenta como abierta.
 */
export function isWithinServiceWindow(
  lastInboundAt: Date | string | number | null | undefined,
  options: WindowOptions = {},
): boolean {
  const last = toDate(lastInboundAt);
  if (!last) return false;
  const now = options.now ?? new Date();
  const margin = options.safetyMarginMs ?? SERVICE_WINDOW_SAFETY_MARGIN_MS;
  const elapsed = now.getTime() - last.getTime();
  if (Number.isNaN(elapsed)) return false;
  if (elapsed < 0) return true;
  return elapsed < SERVICE_WINDOW_MS - margin;
}

/** Cuándo cierra la ventana según Meta (sin margen), o `null` si nunca escribió. */
export function serviceWindowClosesAt(lastInboundAt: Date | string | number | null | undefined): Date | null {
  const last = toDate(lastInboundAt);
  return last ? new Date(last.getTime() + SERVICE_WINDOW_MS) : null;
}

/** Texto libre o plantilla. */
export function requiredMessageKind(
  lastInboundAt: Date | string | number | null | undefined,
  options: WindowOptions = {},
): 'free-form' | 'template' {
  return isWithinServiceWindow(lastInboundAt, options) ? 'free-form' : 'template';
}
