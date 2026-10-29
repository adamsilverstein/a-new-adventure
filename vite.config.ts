import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// Relative base so the build works on GitHub Pages and itch.io alike.
	base: './',
	resolve: {
		alias: {
			'@core': fileURLToPath(new URL('./src/core', import.meta.url)),
			'@art': fileURLToPath(new URL('./src/art', import.meta.url)),
		},
	},
	build: {
		target: 'es2022',
		chunkSizeWarningLimit: 8192,
	},
	server: { port: 5173 },
	preview: { port: 4173, strictPort: true },
	test: {
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
		environment: 'node',
	},
});
