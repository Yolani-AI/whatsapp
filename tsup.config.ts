import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    phone: 'src/phone.ts',
    recipient: 'src/recipient.ts',
    errors: 'src/errors.ts',
    status: 'src/status.ts',
    window: 'src/window.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: 'es2020',
});
