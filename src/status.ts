/**
 * Acuses de un mensaje saliente (`statuses[]` del webhook de Cloud API).
 *
 * Meta no garantiza el orden. Dos cosas que pasan en producción:
 *
 * 1. Un `delivered` llega DESPUÉS del `read` del mismo mensaje (reintentos de
 *    su lado, dos webhooks en paralelo). Si escribes el último que llega, las
 *    palomitas azules regresan a grises. El estado solo debe avanzar.
 *
 * 2. Meta manda `failed` (casi siempre 131026) y después `delivered` o `read`
 *    del mismo mensaje: sí llegó. En una base de producción, 13 mensajes así
 *    al 2026-10-10, y los 13 terminaron en `read`. Por eso `failed` va entre
 *    `sent` y `delivered`: un `delivered` posterior lo supera y borra el
 *    motivo del fallo (ya no es cierto), y un `sent` tardío no lo tapa,
 *    porque no prueba que el mensaje llegara.
 *
 * `failed` siempre se aplica: es la única señal de que el mensaje no llegó y
 * trae el motivo.
 */

/** Los estados que Meta manda en `statuses[].status`. */
export const MESSAGE_STATUSES = ['sent', 'delivered', 'read', 'played', 'failed'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/** Orden en el que un estado supera a otro. `pending` es el tuyo antes del primer acuse. */
export const STATUS_ORDER = ['pending', 'sent', 'failed', 'delivered', 'read', 'played'] as const;
export type TrackedStatus = (typeof STATUS_ORDER)[number];

export function isMessageStatus(value: unknown): value is MessageStatus {
  return typeof value === 'string' && (MESSAGE_STATUSES as readonly string[]).includes(value);
}

function rank(status: string | null | undefined): number {
  return (STATUS_ORDER as readonly string[]).indexOf(status ?? 'pending');
}

export interface StatusDecision {
  /** Escribe el estado nuevo. Con `false` no emitas nada al cliente, o pintará el estado viejo. */
  apply: boolean;
  /** Borra el código y el motivo de fallo guardados: el mensaje sí llegó. */
  clearError: boolean;
}

/**
 * ¿Escribo este acuse? Compara el estado guardado con el que acaba de llegar.
 *
 * @example
 * decideStatus('read', 'delivered')   // { apply: false, clearError: false }
 * decideStatus('failed', 'delivered') // { apply: true,  clearError: true }
 * decideStatus('failed', 'sent')      // { apply: false, clearError: false }
 */
export function decideStatus(current: string | null | undefined, incoming: string): StatusDecision {
  if (incoming === 'failed') return { apply: true, clearError: false };
  const incomingRank = rank(incoming);
  if (incomingRank < 0) return { apply: false, clearError: false };
  const currentRank = Math.max(rank(current), 0);
  const apply = incomingRank > currentRank;
  return { apply, clearError: apply };
}

/**
 * El estado final de una lista de acuses en el orden en que llegaron.
 * Útil para reconstruir un estado desde un log de webhooks.
 */
export function reduceStatuses(statuses: readonly string[], initial: TrackedStatus = 'pending'): TrackedStatus {
  let current: string = initial;
  for (const incoming of statuses) {
    if (decideStatus(current, incoming).apply) current = incoming;
  }
  return current as TrackedStatus;
}

/**
 * La misma regla en SQL, para aplicarla en un `UPDATE … WHERE` atómico sin
 * leer antes la fila. Devuelve la condición; `$incoming` es el placeholder del
 * estado que llegó y `column` la columna del estado guardado.
 *
 * @example
 * `UPDATE messages SET status = $1 WHERE wamid = $2 AND ${statusAdvancesSql('status', '$1')}`
 */
export function statusAdvancesSql(column: string, incoming: string): string {
  const list = STATUS_ORDER.map((s) => `'${s}'`).join(',');
  return (
    `(${incoming} = 'failed' OR array_position(ARRAY[${list}]::text[], ${incoming}::text)` +
    ` > array_position(ARRAY[${list}]::text[], COALESCE(${column}, 'pending')::text))`
  );
}
