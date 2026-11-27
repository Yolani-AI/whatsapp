/**
 * A quién se le manda: teléfono o BSUID.
 *
 * El BSUID («business-scoped user ID») es el identificador de un usuario de
 * WhatsApp dentro de un portafolio de negocio. Meta lo manda en `user_id` y
 * `from_user_id` de los webhooks, y lo acepta como destinatario en el campo
 * `recipient` del envío. Llega con los nombres de usuario de WhatsApp: un
 * cliente puede escribirte sin que veas su teléfono.
 *
 * Forma: `CC.<alfanumérico>` (`MX.AbC123…`); el de la empresa padre lleva
 * `ENT.` en medio (`US.ENT.1181…`).
 *
 * Detalle que cuesta un mensaje perdido: si mandas `to` y `recipient` juntos,
 * Meta usa `to`. Nunca los mandes juntos.
 */

const BSUID_RE = /^[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$/;

/** ¿Es un BSUID? */
export function isBsuid(value: unknown): boolean {
  return typeof value === 'string' && BSUID_RE.test(value.trim());
}

/**
 * Los campos de destinatario para el cuerpo de `POST /{phone_number_id}/messages`.
 *
 * Un BSUID va en `recipient`; un teléfono, en `to` y solo con dígitos. Nunca
 * devuelve los dos.
 *
 * @example
 * { messaging_product: 'whatsapp', ...recipientFields('+52 55 1234 5678'), type: 'text', text: { body: 'Hola' } }
 * // { to: '525512345678' }
 * recipientFields('MX.AbC123') // { recipient: 'MX.AbC123' }
 */
export function recipientFields(to: string): { to: string } | { recipient: string } {
  const value = String(to ?? '').trim();
  if (isBsuid(value)) return { recipient: value };
  return { to: value.replace(/\D/g, '') };
}
