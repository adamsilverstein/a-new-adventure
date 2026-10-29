import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** Separate Vite root for the spike viewer, so nothing here enters the game bundle. */
export default defineConfig({
	root: fileURLToPath(new URL('.', import.meta.url)),
	base: './',
	server: { port: 5191, strictPort: true },
	build: { outDir: 'dist', emptyOutDir: true },
});
