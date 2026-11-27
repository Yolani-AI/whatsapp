# @yolani/whatsapp

**Lo que la documentación de WhatsApp Cloud API no te dice**, en funciones puras de TypeScript.

Cualquiera arma un cliente de la API en diez minutos (o en dos, con un agente). Lo difícil llega
después, con tráfico real: el mismo cliente partido en dos contactos por el `521` de México, palomitas
azules que regresan a grises, un `131026` que no era definitivo, un `100` que en realidad significa que
tu número lleva 15 horas sin servicio. Este paquete es lo que aprendimos en
[Yolani](https://yolani.com) atendiendo negocios de LATAM por WhatsApp, con la fecha y la evidencia de
cada regla.

- **Sin dependencias pesadas.** Solo `libphonenumber-js`. Sin red, sin base, sin estado.
- **Español primero, inglés también.** Las explicaciones de errores vienen en los dos idiomas.
- **Hecho para agentes.** Trae [`llms.txt`](./llms.txt) y el catálogo de errores en
  [JSON](./catalog/errors.json), para que tu agente consulte esto en vez de inventar códigos.

```bash
npm install @yolani/whatsapp
```

## Teléfonos: un cliente, un contacto

WhatsApp sigue mandando los móviles mexicanos con el `1` viejo (`521…`), aunque el E.164 vigente es
`52…` desde 2019. En una base de producción con ~33,500 contactos mexicanos, **32,980 llegaron con `521`**
y solo 519 con `52` (2026-09-10). Si guardas el número como lo escribió una persona y casas el entrante
por `wa_id`, el mismo cliente queda con dos historiales.

```ts
import { normalizeE164, toWaId, isSamePhone, phoneMatchKey } from '@yolani/whatsapp/phone';

normalizeE164('55 1234 5678', { defaultCountry: 'MX' }); // '+525512345678'
normalizeE164('+52 1 55 1234 5678');                     // '+525512345678'
toWaId('+525512345678');                                 // '5215512345678' (así llega en el webhook)
isSamePhone('5215512345678', '55-1234-5678', { defaultCountry: 'MX' }); // true
phoneMatchKey('+52 1 55 1234 5678');                     // '5512345678' (para buscar en una columna con formatos mezclados)
```

`phoneMatchKey` devuelve `null` con menos de 10 dígitos: comparar `'1'` como subcadena casaba con
cualquier contacto.

## Errores: ¿se cayó el número o es del cliente?

```ts
import { explainError, detectOutage } from '@yolani/whatsapp/errors';

try {
  await sendMessage();
} catch (err) {
  const outage = detectOutage(err);         // token, número o cuenta: todo envío va a fallar
  if (outage) return alertOwner(outage);

  const e = explainError(err, 'es');
  // e.category: 'window' | 'recipient' | 'rate-limit' | 'billing' | …
  // e.retry:    'never' | 'backoff' | 'later' | 'after-fix' | 'after-customer-writes'
  // e.explanation, e.action: listos para mostrarle a una persona
}
```

`explainError` y `detectOutage` aceptan lo que tengas: un error de axios, el cuerpo de la respuesta
(`{ error }`), el objeto de error o el arreglo `statuses[].errors` del webhook.

Lo que más cuesta aprender:

| Código | Lo que parece | Lo que es |
|---|---|---|
| `131026` | La ventana de 24 h | El destinatario no puede recibir. Y a veces sí le llegó: Meta manda `delivered` después |
| `131042` | Una caída | Falta el método de pago de la WABA. Dentro de la ventana todo sigue saliendo |
| `100` + «Unsupported post request» | Un parámetro mal puesto | Al token le quitaron la WABA: el número está sin servicio |
| `10` | Permiso denegado | En WhatsApp sí. En Instagram y Messenger es «fuera de la ventana» |
| `131053` | Nada (el envío contestó 200) | El archivo no se pudo procesar; mandarlo igual vuelve a fallar |

El catálogo completo está en [`catalog/errors.json`](./catalog/errors.json). Cada entrada dice si sale
de un **caso real** (`source: "production"`, con fecha) o de la **documentación de Meta**
(`source: "meta-docs"`).

## Acuses fuera de orden

Meta no garantiza el orden de `sent`, `delivered`, `read`. Escribir el último que llega regresa las
palomitas azules a grises. Y a veces manda `failed` y luego `delivered` del mismo mensaje.

```ts
import { decideStatus, statusAdvancesSql } from '@yolani/whatsapp/status';

const { apply, clearError } = decideStatus(message.status, incoming.status);
if (apply) await save({ status: incoming.status, ...(clearError && { errorCode: null }) });

// O en un solo UPDATE atómico (Postgres):
`UPDATE messages SET status = $1 WHERE wamid = $2 AND ${statusAdvancesSql('status', '$1')}`;
```

## La ventana de 24 horas

```ts
import { isWithinServiceWindow, requiredMessageKind } from '@yolani/whatsapp/window';

requiredMessageKind(lastMessageFromCustomerAt); // 'free-form' | 'template'
```

Se cuenta desde el último mensaje **del cliente** y trata como cerrada la ventana a 5 minutos del
límite: equivocarse de ese lado cuesta una plantilla de más, que sí se entrega. No cuentes mensajes
importados: Meta no los vio llegar por la API y no abren ventana.

## BSUID: clientes sin teléfono

Con los nombres de usuario de WhatsApp, un cliente puede escribirte sin que veas su número. Meta lo
identifica con un BSUID (`MX.AbC123…`) que va en `recipient`, no en `to`. Si mandas los dos, Meta usa `to`.

```ts
import { recipientFields } from '@yolani/whatsapp/recipient';

body = { messaging_product: 'whatsapp', ...recipientFields(contact), type: 'text', text: { body } };
```

## Para agentes de código

Si le pides a Claude, Cursor o Copilot que integre WhatsApp, apúntalo a
[`llms.txt`](./llms.txt): ahí está la API en una página y las reglas que un modelo suele contestar mal.

## Notas

- Con TypeScript en `module: node16` y CommonJS, los tipos de `libphonenumber-js` necesitan
  `skipLibCheck: true`. Es de esa librería, no de esta.
- Solo cubre la API oficial (Cloud API). No incluye nada de clientes no oficiales de WhatsApp Web.

## Contribuir

¿Viste un comportamiento de Meta que no está aquí? Abre un issue con el código, lo que pasó y cuándo.
Las reglas nuevas llevan evidencia: ver [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## In English

**What the WhatsApp Cloud API docs don't tell you**, as pure TypeScript functions, learned in production
by [Yolani](https://yolani.com) serving LATAM businesses.

- **Phones:** Mexican numbers still arrive as `521…` in webhooks (legacy format) while E.164 is `52…`;
  `normalizeE164`, `toWaId`, `isSamePhone` and `phoneMatchKey` make every format converge.
- **Errors:** `detectOutage()` tells a dead number (token, number, account) from a recipient or
  transient problem; `explainError(err, 'en')` returns category, retry advice, explanation and action.
  Full catalog with evidence in [`catalog/errors.json`](./catalog/errors.json).
- **Receipts:** `decideStatus()` handles out-of-order `sent`/`delivered`/`read` and the `failed` →
  `delivered` case.
- **24 h window:** `isWithinServiceWindow()` with a safety margin.
- **BSUID:** `recipientFields()` puts a business-scoped user ID in `recipient`, a phone in `to`, never both.

MIT © Yolani
