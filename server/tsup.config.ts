import { defineConfig } from 'tsup';

// One bundled ESM file per entry point. Dependencies stay external (installed in the image);
// the app's shared pure logic (../src/logic, ../packages/contracts) is bundled in.
export default defineConfig({
  entry: { main: 'src/main.ts', migrate: 'src/db/migrate-cli.ts' },
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  splitting: false,
});
