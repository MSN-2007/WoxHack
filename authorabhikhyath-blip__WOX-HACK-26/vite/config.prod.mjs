import { defineConfig } from 'vite';
import { openrouterPlugin } from './openrouter.mjs';
import { skinsPlugin } from './skins.mjs';
import { execSync } from 'node:child_process';
const build = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'local'; } })();

// `npm run build` then `npm run preview` serves the optimised game WITH the same /api/npc proxy.
export default defineConfig({
    base: './',
    define: { __BUILD__: JSON.stringify(build) },
    plugins: [openrouterPlugin(), skinsPlugin()],
    build: { chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: { pixi: ['pixi.js'], planck: ['planck'] } } } },
    preview: { port: 8080 },
});
