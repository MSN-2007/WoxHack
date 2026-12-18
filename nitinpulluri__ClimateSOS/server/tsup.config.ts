import { defineConfig } from 'tsup';

// Bundles the server (and the shared types/helpers it imports) into dist/index.js.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node18',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Keep real npm packages external; only our own code is bundled.
  noExternal: [/^@shared\//],
});
