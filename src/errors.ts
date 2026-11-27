/**
 * Errores de WhatsApp Cloud API explicados: qué significa cada código, de
 * quién es la culpa, si sirve reintentar y qué hacer.
 *
 * La pregunta que más importa no es «¿qué error es?», sino «¿este error
 * significa que el número ya no sirve?». La respuesta tiene que ser «no» para
 * todo lo que es del destinatario o pasajero: un aviso falso de «tu WhatsApp
 * dejó de funcionar» manda a revisar un canal sano, y a la tercera nadie cree
 * los avisos de verdad. Esa decisión es `detectOutage()`.
 *
 * Cada entrada dice de dónde sale (`source`): `production` es un caso visto en
 * tráfico real, con fecha; `meta-docs` sale de la documentación de Meta.
 */

export type Lang = 'es' | 'en';
export type Text = Record<Lang, string>;

/**
 * - `auth`: el token o los permisos de la app. Todo envío falla.
 * - `phone-number`: el número de negocio ya no está registrado o no existe para el token.
 * - `account`: la cuenta está bloqueada por Meta.
 * - `billing`: la WABA no tiene método de pago.
 * - `window`: pasaron 24 h desde el último mensaje del cliente.
 * - `recipient`: el destinatario no puede recibir.
 * - `content`: el mensaje o el archivo está mal armado.
 * - `rate-limit`: demasiados mensajes.
 * - `meta-decision`: Meta decidió no entregarlo; nadie puede hacer nada.
 * - `transient`: falla pasajera de Meta o de la red.
 */
export type ErrorCategory =
  | 'auth'
  | 'phone-number'
  | 'account'
  | 'billing'
  | 'window'
  | 'recipient'
  | 'content'
  | 'rate-limit'
  | 'meta-decision'
  | 'transient';

/**
 * - `never`: reintentar el mismo mensaje vuelve a fallar.
 * - `backoff`: reintenta con espera creciente.
 * - `later`: reintenta en horas, no en segundos.
 * - `after-fix`: solo después de que alguien arregle algo (reconectar, pagar, apelar).
 * - `after-customer-writes`: solo si el cliente vuelve a escribir; mientras, manda plantilla.
 */
export type RetryAdvice = 'never' | 'backoff' | 'later' | 'after-fix' | 'after-customer-writes';

/** Dónde aparece: en la respuesta del `POST` de envío o, minutos después, en el webhook de estados. */
export type ErrorSurface = 'send-response' | 'status-webhook';

export interface ErrorInfo {
  /** Código de Meta. Para rangos (200-299) es el primero. */
  code: number;
  /** Título corto en inglés, como lo nombra Meta. */
  title: string;
  category: ErrorCategory;
  retry: RetryAdvice;
  /** `true` si todo envío por ese número va a fallar hasta que alguien haga algo. */
  outage: boolean;
  surfaces: ErrorSurface[];
  /** Qué pasó, para mostrárselo a una persona. */
  explanation: Text;
  /** Qué hacer. */
  action: Text;
  /** Lo que no es obvio y se aprendió con tráfico real. */
  notes?: Text;
  /**
   * `production`: la regla salió de un caso real en el tráfico de Yolani.
   * `meta-docs`: sale de la documentación de Meta y del manejo general; no
   * tenemos un caso fechado que la respalde (todavía).
   */
  source: 'production' | 'meta-docs';
  /** Fecha (AAAA-MM-DD) del caso real. Solo si `source` es `production`. */
  verifiedAt?: string;
}

const BOTH: ErrorSurface[] = ['send-response', 'status-webhook'];
const SEND: ErrorSurface[] = ['send-response'];
const STATUS: ErrorSurface[] = ['status-webhook'];

const RECONNECT: Text = {
  es: 'Vuelve a conectar el número (genera un token nuevo o repite el registro embebido). Mientras, no sale ningún mensaje.',
  en: 'Reconnect the number (issue a new token or redo Embedded Signup). Until then, no message goes out.',
};

/** El catálogo. Ordenado por categoría. */
export const ERROR_CATALOG: readonly ErrorInfo[] = [
  // ── auth ─────────────────────────────────────────────────────────────
  {
    code: 190,
    title: 'Access token has expired or is invalid',
    category: 'auth',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'El token de acceso venció, se revocó o era de una sesión que se cerró.',
      en: 'The access token expired, was revoked, or belonged to a session that was closed.',
    },
    action: RECONNECT,
    notes: {
      es: 'Un token de usuario vence aunque nadie lo toque; para producción usa un token de usuario del sistema.',
      en: 'User tokens expire on their own; use a system user token in production.',
    },
    source: 'meta-docs',
  },
  {
    code: 3,
    title: 'Capability',
    category: 'auth',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'La app perdió la capacidad de usar la API (permiso retirado o app restringida).',
      en: 'The app lost the capability to use the API (permission removed or app restricted).',
    },
    action: {
      es: 'Revisa en el panel de la app de Meta que siga teniendo acceso a WhatsApp Business Messaging.',
      en: 'Check in the Meta app dashboard that it still has WhatsApp Business Messaging access.',
    },
    source: 'meta-docs',
  },
  {
    code: 10,
    title: 'Permission denied',
    category: 'auth',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'El token no tiene el permiso que pide la operación, o se lo quitaron.',
      en: 'The token lacks the permission the call needs, or it was removed.',
    },
    action: RECONNECT,
    notes: {
      es: 'Solo en WhatsApp. En Instagram y Messenger el código 10 (subcódigo 2534022) es «fuera de la ventana de 24 h», otra cosa por completo. Usa isOutsideWindowError() con el canal.',
      en: 'WhatsApp only. On Instagram and Messenger, code 10 (subcode 2534022) means "outside the 24 h window", something else entirely. Use isOutsideWindowError() with the channel.',
    },
    source: 'meta-docs',
  },
  {
    code: 200,
    title: 'Permission errors (200-299)',
    category: 'auth',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'Al token le falta un permiso (todo el rango 200-299).',
      en: 'The token is missing a permission (the whole 200-299 range).',
    },
    action: RECONNECT,
    source: 'meta-docs',
  },
  {
    code: 131005,
    title: 'Access denied',
    category: 'auth',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'Meta negó el acceso: el token ya no tiene permiso sobre este número o esta WABA.',
      en: 'Meta denied access: the token no longer has permission on this number or WABA.',
    },
    action: {
      es: 'Revisa con GET /debug_token que el token siga viendo la WABA (granular_scopes → target_ids). /me/permissions puede decir que sí y equivocarse.',
      en: 'Check with GET /debug_token that the token still sees the WABA (granular_scopes → target_ids). /me/permissions may say yes and be wrong.',
    },
    source: 'meta-docs',
  },

  // ── phone-number ─────────────────────────────────────────────────────
  {
    code: 133010,
    title: 'Phone number not registered',
    category: 'phone-number',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'El número de negocio no está registrado en Cloud API.',
      en: 'The business phone number is not registered on Cloud API.',
    },
    action: {
      es: 'Registra el número con POST /{phone_number_id}/register y su PIN de dos pasos.',
      en: 'Register the number with POST /{phone_number_id}/register and its two-step PIN.',
    },
    source: 'meta-docs',
  },
  {
    code: 131045,
    title: 'Incorrect certificate',
    category: 'phone-number',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'Error de registro del número: su certificado no es válido.',
      en: 'Number registration error: its certificate is not valid.',
    },
    action: {
      es: 'Vuelve a registrar el número.',
      en: 'Register the number again.',
    },
    source: 'meta-docs',
  },
  {
    code: 131037,
    title: 'WhatsApp provided number needs display name approval',
    category: 'phone-number',
    retry: 'after-fix',
    outage: false,
    surfaces: BOTH,
    explanation: {
      es: 'Meta aún no aprueba el nombre para mostrar del número.',
      en: 'Meta has not approved the number’s display name yet.',
    },
    action: {
      es: 'Revisa el estado del nombre en WhatsApp Manager; si lo rechazaron, cámbialo y vuelve a enviarlo a revisión.',
      en: 'Check the display name status in WhatsApp Manager; if rejected, change it and resubmit.',
    },
    source: 'meta-docs',
  },

  // ── account ──────────────────────────────────────────────────────────
  {
    code: 131031,
    title: 'Account has been locked',
    category: 'account',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'Meta bloqueó la cuenta de WhatsApp Business.',
      en: 'Meta locked the WhatsApp Business account.',
    },
    action: {
      es: 'Solo lo arregla el dueño desde Meta Business Manager (Calidad de la cuenta → solicitar revisión).',
      en: 'Only the owner can fix it from Meta Business Manager (Account quality → request review).',
    },
    source: 'meta-docs',
  },
  {
    code: 368,
    title: 'Temporarily blocked for policies violations',
    category: 'account',
    retry: 'after-fix',
    outage: true,
    surfaces: SEND,
    explanation: {
      es: 'Bloqueo temporal por violar las políticas de Meta.',
      en: 'Temporary block for violating Meta policies.',
    },
    action: {
      es: 'Revisa Calidad de la cuenta en Meta Business Manager; el bloqueo dice cuándo termina.',
      en: 'Check Account quality in Meta Business Manager; the block says when it ends.',
    },
    source: 'meta-docs',
  },

  // ── billing ──────────────────────────────────────────────────────────
  {
    code: 131042,
    title: 'Business eligibility payment issue',
    category: 'billing',
    retry: 'after-fix',
    outage: false,
    surfaces: STATUS,
    explanation: {
      es: 'La WABA no tiene un método de pago activo: Meta no entrega nada iniciado por el negocio (plantillas).',
      en: 'The WABA has no active payment method: Meta delivers nothing business-initiated (templates).',
    },
    action: {
      es: 'Agrega o corrige el método de pago de la WABA en Meta Business Manager → Facturación. Se arregla en cinco minutos.',
      en: 'Add or fix the WABA payment method in Meta Business Manager → Billing. Five-minute fix.',
    },
    notes: {
      es: 'No es una caída del número: las respuestas dentro de la ventana de 24 h siguen saliendo. Llega en el webhook de estados, no en la respuesta del envío (que contesta 200). Avisa al dueño, porque nadie más lo va a ver.',
      en: 'Not a number outage: replies inside the 24 h window still go out. It arrives in the status webhook, not in the send response (which returns 200). Alert the owner; nobody else will notice.',
    },
    source: 'production',
    verifiedAt: '2026-10-13',
  },

  // ── window ───────────────────────────────────────────────────────────
  {
    code: 131047,
    title: 'Re-engagement message',
    category: 'window',
    retry: 'after-customer-writes',
    outage: false,
    surfaces: BOTH,
    explanation: {
      es: 'Pasaron más de 24 horas desde el último mensaje del cliente: fuera de esa ventana solo sale una plantilla aprobada.',
      en: 'More than 24 hours passed since the customer’s last message: outside that window only an approved template goes out.',
    },
    action: {
      es: 'Manda una plantilla aprobada. Reintentar el texto libre no sirve hasta que el cliente vuelva a escribir.',
      en: 'Send an approved template. Retrying free-form text won’t work until the customer writes again.',
    },
    notes: {
      es: 'Los mensajes importados (historial al conectar el número) no abren ventana: Meta no los vio llegar por la API.',
      en: 'Imported messages (history synced when connecting the number) don’t open a window: Meta never saw them arrive through the API.',
    },
    source: 'production',
    verifiedAt: '2026-10-05',
  },

  // ── recipient ────────────────────────────────────────────────────────
  {
    code: 131026,
    title: 'Message undeliverable',
    category: 'recipient',
    retry: 'never',
    outage: false,
    surfaces: STATUS,
    explanation: {
      es: 'El destinatario no puede recibir el mensaje: no tiene WhatsApp, lo tiene desactualizado o no ha aceptado los términos nuevos.',
      en: 'The recipient can’t receive the message: no WhatsApp, an outdated app, or new terms not accepted.',
    },
    action: {
      es: 'Confirma el número con el cliente por otro medio. No reintentes en bucle.',
      en: 'Confirm the number with the customer some other way. Don’t retry in a loop.',
    },
    notes: {
      es: 'NO es la ventana de 24 h, aunque es fácil confundirlos. Y no siempre es definitivo: Meta a veces manda 131026 y después delivered o read del mismo mensaje (13 casos, todos terminaron leídos). Usa decideStatus() para que un acuse posterior borre el fallo.',
      en: 'It is NOT the 24 h window, though they are easy to confuse. And it isn’t always final: Meta sometimes sends 131026 and later delivered or read for the same message (13 cases, all ended read). Use decideStatus() so a later receipt clears the failure.',
    },
    source: 'production',
    verifiedAt: '2026-10-10',
  },

  // ── content ──────────────────────────────────────────────────────────
  {
    code: 131053,
    title: 'Media upload error',
    category: 'content',
    retry: 'never',
    outage: false,
    surfaces: STATUS,
    explanation: {
      es: 'Meta aceptó el envío pero no pudo procesar el archivo (formato real distinto del declarado, codec, tamaño o liga caída).',
      en: 'Meta accepted the send but couldn’t process the file (real format differs from the declared one, codec, size, or a dead link).',
    },
    action: {
      es: 'Lee error_data.details: dice cuál de todas fue. Corrige el archivo; mandarlo igual vuelve a fallar.',
      en: 'Read error_data.details: it says which one it was. Fix the file; sending it again fails again.',
    },
    notes: {
      es: 'El POST contestó 200, así que sin leer el webhook nadie se entera. Se vio un caso de 66 envíos de los mismos 5 videos en dos semanas, todos rechazados.',
      en: 'The POST returned 200, so without reading the webhook nobody notices. One case: 66 sends of the same 5 videos over two weeks, all rejected.',
    },
    source: 'production',
    verifiedAt: '2026-10-10',
  },
  {
    code: 131009,
    title: 'Parameter value is not valid',
    category: 'content',
    retry: 'never',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'Un valor del mensaje no es válido (un parámetro de plantilla, un botón, un enlace).',
      en: 'A value in the message is not valid (a template parameter, a button, a link).',
    },
    action: {
      es: 'Lee error_data.details y valida el mensaje antes de mandarlo.',
      en: 'Read error_data.details and validate the message before sending.',
    },
    source: 'meta-docs',
  },
  {
    code: 100,
    title: 'Invalid parameter',
    category: 'content',
    retry: 'never',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'Un parámetro de la petición no es válido.',
      en: 'A request parameter is not valid.',
    },
    action: {
      es: 'Lee el mensaje y error_data.details.',
      en: 'Read the message and error_data.details.',
    },
    notes: {
      es: 'Dos variantes del 100 son en realidad una caída: con subcódigo 33 (el phone_number_id ya no existe para el token) y sin subcódigo con «Unsupported post request» / «Unsupported request - method type: post», que es como contesta el envío cuando al token le quitaron la WABA. Un caso así pasó 15 horas sin servicio y sin aviso. detectOutage() las reconoce.',
      en: 'Two variants of 100 are actually an outage: subcode 33 (the phone_number_id no longer exists for the token) and no subcode with "Unsupported post request" / "Unsupported request - method type: post", which is how a send answers when the token lost the WABA. One such case went 15 hours down with no alert. detectOutage() recognizes them.',
    },
    source: 'production',
    verifiedAt: '2026-10-21',
  },

  // ── rate-limit ───────────────────────────────────────────────────────
  {
    code: 131056,
    title: '(Business Account, Consumer Account) pair rate limit hit',
    category: 'rate-limit',
    retry: 'backoff',
    outage: false,
    surfaces: BOTH,
    explanation: {
      es: 'Demasiados mensajes al mismo destinatario en poco tiempo.',
      en: 'Too many messages to the same recipient in a short time.',
    },
    action: {
      es: 'Espera unos minutos y reintenta a ese destinatario; los demás no están afectados.',
      en: 'Wait a few minutes and retry that recipient; others are not affected.',
    },
    source: 'meta-docs',
  },
  {
    code: 131048,
    title: 'Spam rate limit hit',
    category: 'rate-limit',
    retry: 'later',
    outage: false,
    surfaces: BOTH,
    explanation: {
      es: 'Meta limitó cuántos mensajes puede mandar el número porque muchos se marcaron como spam o se bloquearon.',
      en: 'Meta limited how many messages the number can send because many were flagged as spam or blocked.',
    },
    action: {
      es: 'Baja el volumen y revisa la calidad del número en WhatsApp Manager. Limita, no apaga el número.',
      en: 'Lower the volume and check the number’s quality in WhatsApp Manager. It limits, it doesn’t shut the number down.',
    },
    source: 'meta-docs',
  },
  {
    code: 130429,
    title: 'Rate limit hit',
    category: 'rate-limit',
    retry: 'backoff',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'Se superó el ritmo de envío (mensajes por segundo) del número.',
      en: 'The number’s throughput (messages per second) was exceeded.',
    },
    action: {
      es: 'Reintenta con espera creciente y reparte los envíos masivos.',
      en: 'Retry with growing backoff and spread out bulk sends.',
    },
    source: 'meta-docs',
  },
  {
    code: 80007,
    title: 'Rate limit issues',
    category: 'rate-limit',
    retry: 'backoff',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'La WABA llegó a su límite de llamadas.',
      en: 'The WABA reached its call rate limit.',
    },
    action: {
      es: 'Reintenta con espera creciente.',
      en: 'Retry with growing backoff.',
    },
    source: 'meta-docs',
  },
  {
    code: 4,
    title: 'Too many calls',
    category: 'rate-limit',
    retry: 'backoff',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'La app hizo demasiadas llamadas a la API.',
      en: 'The app made too many API calls.',
    },
    action: {
      es: 'Reintenta con espera creciente.',
      en: 'Retry with growing backoff.',
    },
    source: 'meta-docs',
  },

  // ── meta-decision ────────────────────────────────────────────────────
  {
    code: 131049,
    title: 'Message not delivered to maintain healthy ecosystem engagement',
    category: 'meta-decision',
    retry: 'later',
    outage: false,
    surfaces: STATUS,
    explanation: {
      es: 'Meta decidió no entregar el mensaje de marketing para cuidar la experiencia del usuario (límite de frecuencia por usuario).',
      en: 'Meta chose not to deliver the marketing message to protect the user’s experience (per-user frequency limit).',
    },
    action: {
      es: 'No reintentes enseguida: vuelve a intentar en días, no en minutos.',
      en: 'Don’t retry right away: try again in days, not minutes.',
    },
    source: 'production',
    verifiedAt: '2026-10-10',
  },
  {
    code: 130472,
    title: 'User’s number is part of an experiment',
    category: 'meta-decision',
    retry: 'never',
    outage: false,
    surfaces: STATUS,
    explanation: {
      es: 'El destinatario está en un experimento de Meta y por ahora no recibe mensajes de marketing.',
      en: 'The recipient is in a Meta experiment and currently doesn’t receive marketing messages.',
    },
    action: {
      es: 'Nada que hacer: no cuentes este envío como fallo tuyo.',
      en: 'Nothing to do: don’t count this send as your failure.',
    },
    source: 'meta-docs',
  },

  // ── transient ────────────────────────────────────────────────────────
  {
    code: 131000,
    title: 'Something went wrong',
    category: 'transient',
    retry: 'backoff',
    outage: false,
    surfaces: BOTH,
    explanation: {
      es: 'Error desconocido de Meta.',
      en: 'Unknown error on Meta’s side.',
    },
    action: {
      es: 'Reintenta con espera creciente.',
      en: 'Retry with growing backoff.',
    },
    source: 'meta-docs',
  },
  {
    code: 2,
    title: 'API Service',
    category: 'transient',
    retry: 'backoff',
    outage: false,
    surfaces: SEND,
    explanation: {
      es: 'El servicio de Meta no está disponible por un momento.',
      en: 'Meta’s service is temporarily unavailable.',
    },
    action: {
      es: 'Reintenta con espera creciente.',
      en: 'Retry with growing backoff.',
    },
    source: 'meta-docs',
  },
];

const BY_CODE = new Map<number, ErrorInfo>(ERROR_CATALOG.map((e) => [e.code, e]));
const PERMISSION_RANGE = BY_CODE.get(200)!;

/** La entrada del catálogo para un código, o `undefined` si no la hay. */
export function getErrorInfo(code: number | string | null | undefined): ErrorInfo | undefined {
  const n = Number(code);
  if (!Number.isFinite(n)) return undefined;
  if (n >= 200 && n <= 299) return PERMISSION_RANGE;
  return BY_CODE.get(n);
}

/** El objeto `error` de Graph (`response.data.error`) o un elemento de `statuses[].errors[]`. */
export interface GraphError {
  code?: unknown;
  error_subcode?: unknown;
  message?: unknown;
  title?: unknown;
  type?: unknown;
  error_data?: { details?: unknown } | null;
}

/**
 * Saca el objeto de error de Graph de lo que tengas: el objeto mismo, el
 * cuerpo de la respuesta (`{ error }`), un error de axios (`err.response.data.error`)
 * o el arreglo `statuses[].errors`.
 */
export function extractGraphError(input: unknown): { error: GraphError | null; httpStatus?: number } {
  if (!input || typeof input !== 'object') return { error: null };
  if (Array.isArray(input)) return extractGraphError(input[0]);
  const obj = input as Record<string, unknown>;
  const response = obj.response as { status?: unknown; data?: unknown } | undefined;
  if (response && typeof response === 'object') {
    const httpStatus = Number(response.status) || undefined;
    const data = response.data as { error?: GraphError } | undefined;
    return { error: data?.error ?? null, httpStatus };
  }
  if (obj.error && typeof obj.error === 'object') return { error: obj.error as GraphError };
  if ('code' in obj) return { error: obj as GraphError };
  return { error: null };
}

function detailOf(e: GraphError | null | undefined, fallback: string): string {
  const text = String(e?.error_data?.details || e?.message || e?.title || fallback);
  return text.slice(0, 300);
}

export interface ExplainedError {
  code: number | null;
  subcode: number | null;
  /** La entrada del catálogo, si el código está. */
  info?: ErrorInfo;
  category: ErrorCategory | 'unknown';
  retry: RetryAdvice;
  outage: boolean;
  explanation: string;
  action: string;
  /** Lo que dijo Meta, recortado a 300 caracteres. */
  metaDetail: string;
}

/**
 * Explica un error de WhatsApp Cloud API en el idioma pedido.
 *
 * @example
 * try { await send() } catch (err) {
 *   const e = explainError(err, 'es')
 *   if (e.outage) alertOwner(e.explanation, e.action)
 * }
 */
export function explainError(input: unknown, lang: Lang = 'es'): ExplainedError {
  const { error, httpStatus } = extractGraphError(input);
  const codeNum = Number(error?.code);
  const code = Number.isFinite(codeNum) && codeNum !== 0 ? codeNum : null;
  const subNum = Number(error?.error_subcode);
  const subcode = Number.isFinite(subNum) && subNum !== 0 ? subNum : null;
  const metaDetail = detailOf(error, httpStatus ? `HTTP ${httpStatus}` : '');
  const outage = detectOutage(input);

  if (outage && code === 100) {
    const info = BY_CODE.get(133010)!;
    return {
      code,
      subcode,
      info: getErrorInfo(100),
      category: 'phone-number',
      retry: 'after-fix',
      outage: true,
      explanation:
        lang === 'es'
          ? 'El token ya no ve este número: el phone_number_id no existe para él o le quitaron la WABA.'
          : 'The token can no longer see this number: the phone_number_id doesn’t exist for it or it lost the WABA.',
      action: RECONNECT[lang] + ' ' + info.action[lang],
      metaDetail,
    };
  }

  const info = getErrorInfo(code);
  if (info) {
    return {
      code,
      subcode,
      info,
      category: info.category,
      retry: info.retry,
      outage: info.outage,
      explanation: info.explanation[lang],
      action: info.action[lang],
      metaDetail,
    };
  }

  if (outage) {
    return {
      code,
      subcode,
      category: 'auth',
      retry: 'after-fix',
      outage: true,
      explanation: lang === 'es' ? 'Meta rechazó las credenciales (HTTP 401).' : 'Meta rejected the credentials (HTTP 401).',
      action: RECONNECT[lang],
      metaDetail,
    };
  }

  const serverError = httpStatus !== undefined && httpStatus >= 500;
  return {
    code,
    subcode,
    category: serverError ? 'transient' : 'unknown',
    retry: serverError ? 'backoff' : 'never',
    outage: false,
    explanation:
      metaDetail ||
      (lang === 'es' ? 'WhatsApp no entregó el mensaje.' : 'WhatsApp did not deliver the message.'),
    action: serverError
      ? lang === 'es'
        ? 'Reintenta con espera creciente.'
        : 'Retry with growing backoff.'
      : lang === 'es'
        ? 'Código no catalogado: revisa el detalle de Meta.'
        : 'Uncatalogued code: check Meta’s detail.',
    metaDetail,
  };
}

export type OutageKind = 'auth' | 'phone-number' | 'account';

export interface Outage {
  kind: OutageKind;
  /** `190`, `100/33`, `100/unsupported`, `http_401`, `status:BANNED`… */
  code: string;
  detail: string;
}

/** `phone_number_id` inexistente para este token. */
const SUBCODE_OBJECT_MISSING = 33;
/** El mismo caso cuando Meta no manda el subcódigo. Un 100 cualquiera es de parámetros. */
const NO_ACCESS_TO_OBJECT = /^unsupported (post|get) request|^unsupported request - method type/i;

/**
 * ¿Este error significa que el número ya no sirve? Devuelve la causa o `null`.
 *
 * Abre caída: token (190, 10, 3, 200-299, 131005, HTTP 401 sin cuerpo),
 * número (133010, 131045, 100/33, 100 «Unsupported post request») y cuenta
 * (131031, 368). NO la abre todo lo demás, a propósito: lo del destinatario,
 * la ventana, el contenido, los límites, lo pasajero y la facturación
 * (131042, que tiene su propio aviso: dentro de la ventana sigue saliendo).
 *
 * Solo para la API de WhatsApp. En Messenger e Instagram el 10 es la ventana.
 */
export function detectOutage(input: unknown): Outage | null {
  const { error, httpStatus } = extractGraphError(input);
  const code = Number(error?.code);
  if (!Number.isFinite(code) || code === 0) {
    return httpStatus === 401 ? { kind: 'auth', code: 'http_401', detail: detailOf(error, 'HTTP 401') } : null;
  }
  const info = getErrorInfo(code);
  if (code === 100) {
    if (Number(error?.error_subcode) === SUBCODE_OBJECT_MISSING) {
      return { kind: 'phone-number', code: '100/33', detail: detailOf(error, 'phone_number_id not found') };
    }
    if (NO_ACCESS_TO_OBJECT.test(String(error?.message ?? '').trim())) {
      return { kind: 'phone-number', code: '100/unsupported', detail: detailOf(error, 'Token lost access') };
    }
    return null;
  }
  if (info?.outage && (info.category === 'auth' || info.category === 'phone-number' || info.category === 'account')) {
    return { kind: info.category, code: String(code), detail: detailOf(error, info.title) };
  }
  return null;
}

/**
 * El `status` que devuelve `GET /{phone_number_id}?fields=status`.
 * `CONNECTED`, `FLAGGED`, `RATE_LIMITED`, `RESTRICTED` y `PENDING` siguen
 * mandando; solo `BANNED`, `DELETED` y `DISCONNECTED` dejan el número sin servicio.
 */
export function phoneNumberStatusOutage(status: unknown): Outage | null {
  const s = String(status ?? '').trim().toUpperCase();
  if (s === 'BANNED') return { kind: 'account', code: 'status:BANNED', detail: 'Meta reports the number as banned' };
  if (s === 'DELETED' || s === 'DISCONNECTED') {
    return { kind: 'phone-number', code: `status:${s}`, detail: `Meta reports the number as ${s}` };
  }
  return null;
}

/** Código y subcódigo de «fuera de la ventana» en Messenger e Instagram. */
const MESSENGER_WINDOW_CODE = 10;
const MESSENGER_WINDOW_SUBCODE = 2534022;

/**
 * ¿El envío falló por estar fuera de la ventana de 24 h? En WhatsApp es el
 * 131047. En Messenger e Instagram es el 10 con subcódigo 2534022 (o el texto
 * «outside of allowed window»), que en WhatsApp significaría otra cosa.
 */
export function isOutsideWindowError(input: unknown, channel: 'whatsapp' | 'messenger' | 'instagram' = 'whatsapp'): boolean {
  const { error } = extractGraphError(input);
  if (!error) return false;
  const code = Number(error.code);
  if (channel === 'whatsapp') return code === 131047;
  if (code !== MESSENGER_WINDOW_CODE) return false;
  if (Number(error.error_subcode) === MESSENGER_WINDOW_SUBCODE) return true;
  return String(error.message ?? '').toLowerCase().includes('outside of allowed window');
}
