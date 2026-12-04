import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Rapier's compat build inlines its 3 MB wasm as base64, which gzips to about 1.6 MB and is
 * most of the first load. In release builds, load the .wasm file it ships beside the JS
 * instead: same module, about 1.2 MB gzipped, and the browser can compile it while it
 * streams. Dev keeps the inline copy (deps are prebundled there). QA P8.
 */
function rapierWasmAsFile(): Plugin {
	const inline = /[A-Za-z_$][\w$]*\.toByteArray\("[A-Za-z0-9+/]+={0,2}"\)\.buffer/;
	return {
		name: 'ana:rapier-wasm-as-file',
		apply: 'build',
		enforce: 'pre',
		transform(code, id) {
			if (!id.includes('@dimforge/rapier3d-compat') || !id.endsWith('rapier.mjs')) return null;
			if (!inline.test(code)) this.error('rapier3d-compat no longer inlines its wasm the way this plugin expects; update or remove it');
			return { code: code.replace(inline, 'new URL("./rapier_wasm3d_bg.wasm", import.meta.url)'), map: null };
		},
	};
}

export default defineConfig({
	// Relative base so the build works on GitHub Pages and itch.io alike.
	base: './',
	plugins: [rapierWasmAsFile()],
	resolve: {
		alias: {
			'@core': fileURLToPath(new URL('./src/core', import.meta.url)),
			'@art': fileURLToPath(new URL('./src/art', import.meta.url)),
		},
	},
	build: {
		target: 'es2022',
		chunkSizeWarningLimit: 8192,
		// three.js as one chunk beside the entry. Left to itself, a lazy chunk that shares part of
		// three with the entry (the river kit, the troll's kit body) splits it into two or three
		// preloaded pieces, each gzipped apart (#289).
		rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } },
	},
	server: { port: 5173 },
	preview: { port: 4173, strictPort: true },
	test: {
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
		environment: 'node',
		// CPU-bound tests (rendering guitar notes, walking every room state) take a few hundred ms idle, but with
		// e2e or other suites running alongside they ran past the 5 s default (#473). A hang still fails, later.
		testTimeout: 30_000,
		// With that much room a test can grow slow unnoticed: the reporter flags any over 500 ms. The slowest
		// today (rendering notes, walking room states) take up to about 360 ms on an idle machine.
		slowTestThreshold: 500,
	},
});
