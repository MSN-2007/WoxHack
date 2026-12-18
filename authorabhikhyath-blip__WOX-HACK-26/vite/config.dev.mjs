import { defineConfig } from 'vite';
import { openrouterPlugin } from './openrouter.mjs';
import { skinsPlugin } from './skins.mjs';
import { execSync } from 'node:child_process';
const build = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'local'; } })();

export default defineConfig({
    base: './',
    define: { __BUILD__: JSON.stringify(build) },
    plugins: [openrouterPlugin(), skinsPlugin()],
    build: { rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } },
    server: { port: 8080 },
    preview: { port: 8080 },
});
