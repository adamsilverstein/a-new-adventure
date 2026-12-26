/**
 * Bake-off captures for #573: one frozen frame of each room, drawn in each look.
 *   node art-spike/scripts/atmosphere.mjs <outDir> [rooms] [looks] [WxH@dpr,...]
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const [outDir, roomArg = 'village,old-shrine,ruined-bridge', lookArg = 'current,painted,grid,clean', sizeArg = '1280x720@1'] = process.argv.slice(2);
const port = Number(process.env.ART_GAME_PORT ?? 5373);
const ROOMS = {
	village: { mood: 'village', lamps: [] },
	'old-shrine': { mood: 'deepForest', lamps: [{ x: 0, y: 1, z: -2.2, r: 4, hex: 0xffb060, k: 1 }] },
	'thorn-maze': { mood: 'deepForest', lamps: [] },
	'woodcutter-camp': { mood: 'deepForest', lamps: [{ x: 0, y: 0.8, z: 0.5, r: 6.5, hex: 0xff8a3a, k: 2.4 }] },
	'ruined-bridge': {
		mood: 'ruinedBridge',
		lamps: [-1, 1].flatMap((s) => [
			{ x: s * 2.75, y: 1.7, z: 10.8, r: 5.5, hex: 0xff9a4a, k: 2.2 },
			{ x: s * 2.75, y: 1.7, z: -1.5, r: 5, hex: 0xff9a4a, k: 1.8 },
		]),
		lanterns: true,
	},
};
await mkdir(outDir, { recursive: true });
const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
	for (const size of sizeArg.split(',')) {
		const [wh, dpr] = size.split('@');
		const [w, h] = wh.split('x').map(Number);
		for (const room of roomArg.split(',')) {
			const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(dpr ?? 1) });
			page.on('pageerror', (e) => console.error(room, 'pageerror', e.message));
			page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.error(room, m.text().slice(0, 1500)));
			await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=atm&room=${room}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
			await page.waitForTimeout(1500);
			const conf = ROOMS[room];
			await page.evaluate(async (conf) => {
				const g = window.__game;
				g.ctx.time.speed = 0;
				const { ROOMS } = await import('/src/systems/world/rooms/index.ts');
				const s = ROOMS[g.currentRoom].size;
				window.__half = { x: s.width / 2, z: s.depth / 2 };
				if (conf.lanterns) {
					const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
					if (THREE) for (const l of conf.lamps) {
						const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), new THREE.MeshStandardMaterial({ color: 0x4e2f1c, flatShading: true }));
						post.position.set(l.x, 0.85, l.z);
						post.castShadow = true;
						const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa850).multiplyScalar(3.5) }));
						lamp.position.set(l.x, 1.8, l.z);
						g.ctx.scene.add(post, lamp);
					}
				}
			}, conf);
			for (const look of lookArg.split(',')) {
				await page.evaluate(({ look, conf, grid }) => {
					window.__stage.time(20);
					window.__stage.set(look, conf.mood, window.__half, conf.lamps, grid);
				}, { look, conf, grid: Math.round((w * 640) / 1280 / (h < 500 ? 0.8 : 1)) });
				await page.waitForTimeout(500);
				await page.screenshot({ path: `${outDir}/${room}-${look}-${wh}.png` });
				console.log(room, look, wh);
				if (process.env.PAN) {
					// The eye slides east a pixel at a time (at the heir's distance), everything else frozen.
					for (let i = 0; i < 8; i++) {
						await page.evaluate((i) => {
							const { camera } = window.__game.ctx;
							const stage = window.__stage;
							const draw = (window.__draw ??= stage.render);
							stage.render = (dt) => {
								camera.position.x += i * ((2 * 16.5 * Math.tan(Math.PI / 9)) / 720);
								camera.updateMatrixWorld();
								return draw(dt);
							};
						}, i);
						await page.waitForTimeout(250);
						await page.screenshot({ path: `${outDir}/pan-${room}-${look}-${i}.png` });
					}
				}
			}
			await page.close();
		}
	}
} finally {
	await browser.close();
	await server.close();
}
