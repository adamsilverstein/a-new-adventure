/**
 * What the environment kit costs per room on the CPU and in software GL, in a
 * production build: room build time (cold first entry and warm re-entry, from
 * world/'s `buildMs`), the whole room entry with every system's room:entered
 * work (`entryMs`, median of three re-entries) and frame time on the GPU and under SwiftShader (what CI
 * and the e2e suite render with). art:rooms times the cutaway raycast.
 *
 *   npm run art:cost                       # prints a table, writes cost.json
 *   ART_COST_PORT=5333 node art-spike/scripts/cost.mjs <outDir> [rooms]
 *
 * Builds with VITE_E2E=1 (minified like a release, but URL test flags work) into
 * a temp folder, serves it with vite preview, and drives window.__game.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const outDir = process.argv[2] ?? `${repo}art-spike/screenshots/cost`;
const rooms = (process.argv[3] ?? 'village,market-street,cracked-wall,forest-edge,bramble-path,woodcutter-camp,guardian-glade').split(',');
const port = Number(process.env.ART_COST_PORT ?? 5333);
await mkdir(outDir, { recursive: true });

const dist = await mkdtemp(join(tmpdir(), 'ana-cost-'));
process.env.VITE_E2E = '1';
await build({ root: repo, configFile: `${repo}vite.config.ts`, logLevel: 'warn', build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root: repo, configFile: `${repo}vite.config.ts`, build: { outDir: dist }, preview: { port, strictPort: true }, logLevel: 'warn' });

async function measure(gpu) {
	const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', ...(gpu ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] });
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=art-cost`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 120_000 });
	const rows = [];
	for (const room of rooms) {
		const row = await page.evaluate((id) => {
			const g = window.__game;
			const ctx = g.ctx;
			ctx.time.speed = 0;
			g.do('enterRoom', id, null);
			const cold = g.world.buildMs;
			const warm = [];
			const entry = [];
			for (let i = 0; i < 3; i++) {
				const e0 = performance.now();
				g.do('reloadRoom');
				entry.push(performance.now() - e0);
				warm.push(g.world.buildMs);
			}
			warm.sort((a, b) => a - b);
			entry.sort((a, b) => a - b);
			const meshes = [];
			ctx.scene.getObjectByName(`room:${id}`).traverse((o) => o.isMesh && meshes.push(o));
			const { renderer, scene, camera } = ctx;
			const gl = renderer.getContext();
			const px = new Uint8Array(4);
			renderer.render(scene, camera);
			gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			const t0 = performance.now();
			for (let i = 0; i < 5; i++) {
				renderer.render(scene, camera);
				gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			}
			const frame = (performance.now() - t0) / 5;
			let triangles = 0;
			for (const m of meshes) triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
			return { room: id, buildColdMs: cold === undefined ? null : +cold.toFixed(1), buildWarmMs: warm[1] === undefined ? null : +warm[1].toFixed(1), entryMs: +entry[1].toFixed(1), meshes: meshes.length, triangles: Math.round(triangles), frameMs: +frame.toFixed(1) };
		}, room);
		rows.push(row);
	}
	await browser.close();
	return rows;
}

try {
	const gpu = await measure(true);
	const soft = await measure(false);
	const table = gpu.map((r, i) => ({ room: r.room, buildColdMs: r.buildColdMs, buildWarmMs: r.buildWarmMs, entryMs: r.entryMs, meshes: r.meshes, triangles: r.triangles, gpuFrameMs: r.frameMs, swiftshaderFrameMs: soft[i].frameMs }));
	console.table(table);
	await writeFile(`${outDir}/cost.json`, JSON.stringify(table, null, '\t'));
} finally {
	await new Promise((r) => server.httpServer.close(r));
	await rm(dist, { recursive: true, force: true });
}
