// Escribe catalog/errors.json desde dist/ para quien no use JavaScript
// (otros lenguajes, agentes, hojas de cálculo). Con --check falla si el
// archivo en el repo no coincide con el código.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { ERROR_CATALOG } = await import('../dist/errors.js');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const target = fileURLToPath(new URL('../catalog/errors.json', import.meta.url));

const json =
  JSON.stringify(
    {
      $comment: 'Generado por scripts/export-catalog.mjs desde src/errors.ts. No lo edites a mano.',
      package: pkg.name,
      version: pkg.version,
      errors: ERROR_CATALOG,
    },
    null,
    2,
  ) + '\n';

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(target, 'utf8');
  } catch {}
  if (current !== json) {
    console.error('catalog/errors.json no coincide con src/errors.ts: corre `pnpm build`.');
    process.exit(1);
  }
  console.log('catalog/errors.json al día.');
} else {
  writeFileSync(target, json);
  console.log(`catalog/errors.json: ${ERROR_CATALOG.length} errores.`);
}
