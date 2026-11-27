# Contribuir

Este paquete vale por una cosa: que lo que dice sea cierto con tráfico real. Por eso las reglas son pocas
y estrictas.

## Una regla nueva trae evidencia

- **Qué viste:** el código de Meta, el payload (sin datos personales) y qué pasó después.
- **Cuándo:** la fecha. Meta cambia sin avisar; una regla sin fecha no se puede revisar.
- **De dónde sale:** `source: 'production'` si la viste en tráfico real (con `verifiedAt`), o
  `source: 'meta-docs'` si viene de la documentación de Meta.

Una suposición o algo que «debería» pasar no entra. Si no estás seguro, abre un issue y lo confirmamos
juntos.

## Nada de datos de nadie

Ni teléfonos, ni nombres, ni IDs de WABA, ni tokens, ni nombres de negocios. Ni en el código, ni en las
pruebas, ni en los issues. Usa `+525512345678` y `MX.AbC123` como ejemplos.

## Se queda pequeño

- Funciones puras: sin red, sin base, sin estado global.
- Una dependencia en runtime (`libphonenumber-js`). Otra más necesita una buena razón.
- Solo la API oficial de WhatsApp. Nada de clientes no oficiales.
- Cada explicación viene en español y en inglés.

## Antes de abrir el PR

```bash
pnpm install
pnpm check   # typecheck, pruebas, build y que catalog/errors.json esté al día
```

Si tocaste `src/errors.ts`, corre `pnpm build` para regenerar `catalog/errors.json` y súbelo en el mismo PR.

Una prueba nueva por regla nueva, que falle sin tu cambio. No hace falta probar textos.

---

**English:** every new rule needs evidence (error code, payload without personal data, what happened,
date). Mark it `source: 'production'` with `verifiedAt`, or `'meta-docs'`. No personal or business data
anywhere. Pure functions, one runtime dependency, official Cloud API only, explanations in Spanish and
English. Run `pnpm check` before opening a PR.
