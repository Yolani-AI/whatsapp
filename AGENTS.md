# Guía para agentes que trabajan en este repo

Lee [CONTRIBUTING.md](./CONTRIBUTING.md): sus reglas aplican igual a un agente.

- La fuente de verdad del catálogo es `src/errors.ts`. `catalog/errors.json` se genera con `pnpm build`;
  nunca lo edites a mano.
- No agregues un código de error ni cambies una explicación sin evidencia fechada. Si la regla viene de
  tu conocimiento general y no de un caso, va con `source: 'meta-docs'` y sin `verifiedAt`.
- Las explicaciones son para personas que no programan (el dueño de un negocio): di qué pasó y qué hacer,
  sin jerga de la API cuando se pueda.
- Si cambias la API pública, actualiza `llms.txt`, el README y `CHANGELOG.md` en el mismo commit.
- `pnpm check` tiene que pasar.
