import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Separate Vite root for the spike viewer and the art library's contact
 * sheet, so nothing here enters the game bundle. The aliases let the sheet
 * import src/art the way the game does.
 */
export default defineConfig({
	root: fileURLToPath(new URL('.', import.meta.url)),
	base: './',
	resolve: {
		alias: {
			'@core': fileURLToPath(new URL('../src/core', import.meta.url)),
			'@art': fileURLToPath(new URL('../src/art', import.meta.url)),
		},
	},
	server: { port: 5191, strictPort: true, fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } },
	build: {
		outDir: 'dist',
		emptyOutDir: true,
		rollupOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), sheet: fileURLToPath(new URL('sheet.html', import.meta.url)), kit: fileURLToPath(new URL('kit.html', import.meta.url)) } },
	},
});
