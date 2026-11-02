/**
 * Export the three heirs to .glb and capture the review screenshots.
 *
 *   node art-spike/scripts/capture.mjs            # export + screenshots
 *   ART_SPIKE_PORT=5300 node art-spike/scripts/capture.mjs
 *
 * Steps: start the spike's Vite server, export each variant through
 * GLTFExporter into public/glb, reload with ?source=glb to prove the files
 * round-trip (same bones, same clips), then screenshot both sources.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.ART_SPIKE_PORT ?? 5191);
const shots = `${root}screenshots`;
await mkdir(shots, { recursive: true });
await mkdir(`${root}public/glb`, { recursive: true });

const server = await createServer({ configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** Open the viewer at the given viewport (CSS px == device px, so pixel counts are honest). */
async function open(query, width = 1280, height = 720) {
	const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?clean=1&${query}`);
	await page.evaluate(() => window.__spike.ready);
	return page;
}

async function shot(page, name, anim, t, camera, clip, facing = 0.5) {
	await page.evaluate(([c, f]) => (window.__spike.setCamera(c), window.__spike.setFacing(f)), [camera, facing]);
	await page.evaluate(([a, tt]) => window.__spike.pose(a, tt), [anim, t]);
	await page.screenshot({ path: `${shots}/${name}.png`, ...(clip ? { clip } : {}) });
	console.log('shot', name);
}

try {
	// 1. Export.
	const page = await open('source=code');
	for (const id of ['young', 'adult', 'old']) {
		const b64 = await page.evaluate((v) => window.__spike.exportGLB(v), id);
		const buf = Buffer.from(b64, 'base64');
		await writeFile(`${root}public/glb/heir-${id}.glb`, buf);
		console.log(`glb heir-${id}.glb ${(buf.length / 1024).toFixed(1)} KiB`);
	}
	const codeStats = await page.evaluate(() => window.__spike.stats());

	// 2. Screenshots from code, at game distance (720p and 1080p) and close up.
	const poses = [
		['idle', 0],
		['walk', 0.2],
		['dash', 0.12],
		['attack', 0.19],
	];
	for (const [anim, t] of poses) await shot(page, `game-720-${anim}`, anim, t, 'game');
	// 1:1 crop of the heirs at 720p: exactly the pixels a player gets.
	await shot(page, 'game-720-crop-walk', 'walk', 0.2, 'game', { x: 480, y: 250, width: 320, height: 180 });
	await shot(page, 'close-walk', 'walk', 0.2, 'close');
	await shot(page, 'close-idle', 'idle', 0, 'close');
	await shot(page, 'close-back', 'idle', 0, 'close', undefined, Math.PI + 0.5);
	await shot(page, 'game-720-back-walk', 'walk', 0.2, 'game', undefined, Math.PI + 0.5);
	await shot(page, 'game-720-crop-back-walk', 'walk', 0.2, 'game', { x: 480, y: 250, width: 320, height: 180 }, Math.PI + 0.5);
	await shot(page, 'close-dash', 'dash', 0.12, 'close');
	await shot(page, 'close-attack', 'attack', 0.19, 'close');
	await shot(page, 'portrait', 'idle', 0, 'portrait', undefined, 0.2);
	await page.close();

	const hd = await open('source=code', 1920, 1080);
	await shot(hd, 'game-1080-walk', 'walk', 0.2, 'game');
	await shot(hd, 'game-1080-crop-walk', 'walk', 0.2, 'game', { x: 720, y: 375, width: 480, height: 270 });
	await hd.close();

	// 3. Round trip: load the exported files and compare.
	const glb = await open('source=glb');
	const glbStats = await glb.evaluate(() => window.__spike.stats());
	await shot(glb, 'glb-close-attack', 'attack', 0.19, 'close');
	await shot(glb, 'glb-game-720-walk', 'walk', 0.2, 'game');
	await glb.close();

	console.table(codeStats.map((s, i) => ({ ...s, clips: s.clips.join(','), glbTris: glbStats[i].triangles, glbBones: glbStats[i].bones, glbClips: glbStats[i].clips.join(',') })));
	for (const [i, s] of codeStats.entries()) {
		const g = glbStats[i];
		if (g.triangles !== s.triangles || g.bones !== s.bones || g.clips.join() !== s.clips.join()) {
			throw new Error(`Round trip mismatch for ${s.id}`);
		}
	}
	console.log('round trip ok');
} finally {
	await browser.close();
	await server.close();
}
