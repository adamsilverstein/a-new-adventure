/**
 * Screenshot rooms of the real game from the game camera, with draw calls and
 * frame time per room, for before and after comparisons of the environment kit.
 *
 *   node art-spike/scripts/rooms.mjs <outDir> <prefix> [roomId,roomId...]
 *   ART_GAME_PORT=5302 npm run art:rooms -- docs/pr-media/60 after
 *
 * Boots the game's Vite dev server once per room with ?room=<id> (test flags
 * work in dev), waits for the follow camera to settle at the room's spawn,
 * screenshots at 1280x720 and prints a table of draw calls and ms per frame.
 * Optional colour-safe shots with COLOUR_SAFE=1. CHANGED=room:state,... puts
 * those rooms in a changed state first, so doors into them show their tells.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const outDir = process.argv[2] ?? `${repo}art-spike/screenshots/rooms`;
const prefix = process.argv[3] ?? 'room';
const DEFAULT_ROOMS = [
	'village',
	'pot-corridor',
	'dash-gap',
	'cracked-wall',
	'back-alley',
	'market-street',
	'chapel',
	'well-yard',
	'cellar',
	'forest-edge',
	'bramble-path',
	'mossy-bridge',
	'woodcutter-camp',
	'old-shrine',
	'guardian-glade',
];
const rooms = process.argv[4] ? process.argv[4].split(',') : DEFAULT_ROOMS;
const colourSafe = process.env.COLOUR_SAFE === '1';
const changed = (process.env.CHANGED ?? '').split(',').filter(Boolean).map((c) => c.split(':'));
const port = Number(process.env.ART_GAME_PORT ?? 5302);
await mkdir(outDir, { recursive: true });

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
// The real GPU where there is one (Metal on a Mac), so frame times mean something; ART_SWIFTSHADER=1 for CI-like software GL.
const browser = await chromium.launch({
	headless: true,
	args: ['--mute-audio', '--disable-audio-output', ...(process.env.ART_SWIFTSHADER === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'])],
});

const stats = [];
try {
	for (const room of rooms) {
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
		page.on('pageerror', (e) => console.error(room, 'pageerror', e.message));
		if (colourSafe) await page.addInitScript(() => localStorage.setItem('ana:settings', JSON.stringify({ colourSafe: true })));
		await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=art-rooms&room=${room}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
		if (changed.length) {
			await page.evaluate((list) => {
				const g = window.__game;
				for (const [id, state] of list) Object.assign(g.ctx.kingdom.room(id), { stateId: state, changedInGeneration: 1 });
				g.do('reloadRoom');
			}, changed);
		}
		// Freeze the simulation so enemies don't walk into the shot, then let the camera settle.
		await page.waitForTimeout(1200);
		const s = await page.evaluate(async () => {
			const ctx = window.__game.ctx;
			ctx.time.speed = 0;
			const { renderer, scene, camera } = ctx;
			const gl = renderer.getContext();
			const px = new Uint8Array(4);
			renderer.info.autoReset = false;
			renderer.info.reset();
			renderer.render(scene, camera);
			const calls = renderer.info.render.calls;
			const triangles = renderer.info.render.triangles;
			renderer.info.autoReset = true;
			// Render and read back a pixel each frame, so the GPU work is inside the timing (an upper bound).
			for (let i = 0; i < 5; i++) renderer.render(scene, camera);
			gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			const t0 = performance.now();
			for (let i = 0; i < 30; i++) {
				renderer.render(scene, camera);
				gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			}
			const ext = gl.getExtension('WEBGL_debug_renderer_info');
			const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
			const frameMs = (performance.now() - t0) / 30;
			// camera/'s cutaway raycast against this room, the per-frame CPU cost merged meshes add.
			const { Cutaway } = await import('/src/systems/camera/cutaway.ts');
			const cut = new Cutaway();
			const p = ctx.entities.player.position;
			const targets = [p.clone(), p.clone().setY(1)];
			const c0 = performance.now();
			for (let i = 0; i < 50; i++) cut.update(scene, camera, targets, null, 1 / 60);
			const cutawayMs = (performance.now() - c0) / 50;
			cut.dispose();
			return { calls, triangles, ms: +frameMs.toFixed(2), cutawayMs: +cutawayMs.toFixed(3), gpu: gpu.includes('Metal') ? 'metal' : gpu.includes('SwiftShader') ? 'swiftshader' : gpu };
		});
		const name = `${prefix}-${room}${changed.length ? '-tells' : ''}${colourSafe ? '-safe' : ''}`;
		await page.screenshot({ path: `${outDir}/${name}.png` });
		stats.push({ room, ...s });
		console.log('shot', name, JSON.stringify(s));
		await page.close();
	}
	console.table(stats);
	await writeFile(`${outDir}/${prefix}-stats.json`, JSON.stringify(stats, null, '\t'));
} finally {
	await browser.close();
	await server.close();
}
