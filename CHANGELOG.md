# Cambios

## 0.1.0 (sin publicar)

Primera versión, extraída del código de producción de Yolani.

- `phone`: `normalizeE164`, `toWaId`, `waIdToE164`, `isPhoneWaId`, `isSamePhone`, `phoneMatchKey`.
- `errors`: catálogo de 25 errores de Cloud API en español e inglés, `explainError`, `detectOutage`,
  `phoneNumberStatusOutage`, `isOutsideWindowError`. Catálogo también en `catalog/errors.json`.
- `status`: `decideStatus`, `reduceStatuses`, `statusAdvancesSql`.
- `window`: `isWithinServiceWindow`, `requiredMessageKind`, `serviceWindowClosesAt`.
- `recipient`: `isBsuid`, `recipientFields`.
- `llms.txt` para agentes de código.
