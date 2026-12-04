/**
 * Find surfaces that share a plane in the real game's rooms (#442). Two faces on one plane fight in the
 * depth buffer, and show as flicker when the camera moves (#435).
 *
 *   node art-spike/scripts/coplanar.mjs [outDir] [roomId[:stateId],...]
 *   npm run art:coplanar -- ~/Downloads/a-new-adventure/coplanar
 *   npm run art:coplanar -- /tmp/cp ferry-landing:flooded,village
 *
 * Boots the game's Vite dev server and loads each room (every room by default). `findCoplanar`
 * (src/art/coplanar.ts) lists faces that share a plane, face the game camera and aren't covered.
 * Each pair is then drawn close up (ART_DISTANCE, 4 m) from the game camera's heading, at four poses
 * 7 mm apart, each again with the near plane nudged: `fought` is how many pixels change colour, the
 * ones that will flicker as the camera moves (see scanRoom). A strip per pair shows the first and last
 * pose, plain and with those pixels in magenta, to judge by eye.
 *
 * Writes coplanar.json (coplanar-<rooms>.json for a few rooms) and the strips to outDir and prints a table. Uses the real GPU (Metal on a Mac),
 * since depth precision is the point; ART_SWIFTSHADER=1 for software GL.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const outDir = process.argv[2] ?? `${repo}art-spike/screenshots/coplanar`;
const only = process.argv[3] ? process.argv[3].split(',') : null;
const port = Number(process.env.ART_GAME_PORT ?? 5303);
/** How far from each overlap to draw it, metres. Play is about 20 m; nearer shows a small patch. */
const distance = Number(process.env.ART_DISTANCE ?? 4);
await mkdir(outDir, { recursive: true });

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
	headless: true,
	args: ['--mute-audio', '--disable-audio-output', ...(process.env.ART_SWIFTSHADER === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'])],
});

/**
 * In the page: the pairs, each with a count of fought-over pixels and a strip of close-up frames as a PNG data URL.
 *
 * The count is judged by depth alone: each pose is drawn again with the near plane nudged by a few
 * tenths of a millimetre, which changes how depth rounds but nothing on screen. A pixel whose colour
 * changes then is one two surfaces fight over, and that will flicker as the camera moves. Edges and
 * shading don't move, so there is no baseline to subtract. The strip shows the frame with those
 * pixels in magenta beside the plain frame, at two poses.
 */
async function scanRoom(distance) {
	const { findCoplanar } = await import('/src/art/coplanar.ts');
	const { ctx } = window.__game;
	const { scene, camera, renderer } = ctx;
	ctx.time.speed = 0;
	const view = camera.getWorldDirection(camera.position.clone());
	// The heading, and turned 30 degrees each way: about the edges of the screen at 16:9.
	const views = [-0.52, 0, 0.52].map((a) => view.clone().applyAxisAngle(camera.up, a));
	const pairs = findCoplanar(scene, { views, occlusion: true });

	const SIZE = 240;
	const POSES = 4;
	const NEARS = [0, 0.0002, 0.0005, 0.0009];
	const STEP = 24;
	const cam = camera.clone();
	cam.aspect = 1;
	const near = cam.near;
	const canvas = renderer.domElement;
	const old = { w: canvas.width, h: canvas.height, ratio: renderer.getPixelRatio() };
	renderer.setPixelRatio(1);
	renderer.setSize(SIZE, SIZE, false);
	const gl = renderer.getContext();
	const strip = document.createElement('canvas');
	strip.width = SIZE * 4;
	strip.height = SIZE;
	const s2d = strip.getContext('2d');
	const n = SIZE * SIZE * 4;
	const shot = (into) => {
		renderer.render(scene, cam);
		gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, into);
	};
	const put = (px, mask, slot) => {
		const img = new ImageData(SIZE, SIZE);
		// readPixels is bottom-up.
		for (let y = 0; y < SIZE; y++) img.data.set(px.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), y * SIZE * 4);
		if (mask) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (mask[(SIZE - 1 - y) * SIZE + x]) img.data.set([255, 0, 255, 255], (y * SIZE + x) * 4);
		s2d.putImageData(img, slot * SIZE, 0);
	};
	try {
		for (const p of pairs) {
			const at = camera.position.clone().set(...p.at);
			const side = view.clone().cross(camera.up).normalize();
			const base = new Uint8Array(n);
			const other = new Uint8Array(n);
			let fought = 0;
			for (let f = 0; f < POSES; f++) {
				// The game camera's heading, `distance` from the overlap, sliding 7 mm a pose.
				cam.position.copy(at).addScaledVector(view, -distance).addScaledVector(side, f * 0.007);
				cam.lookAt(at);
				const mask = new Uint8Array(SIZE * SIZE);
				for (const [k, dn] of NEARS.entries()) {
					cam.near = near + dn;
					cam.updateProjectionMatrix();
					shot(k ? other : base);
					if (!k) continue;
					for (let i = 0; i < n; i += 4) {
						if (Math.abs(base[i] - other[i]) + Math.abs(base[i + 1] - other[i + 1]) + Math.abs(base[i + 2] - other[i + 2]) > STEP) mask[i / 4] = 1;
					}
				}
				cam.near = near;
				cam.updateProjectionMatrix();
				shot(base);
				fought += mask.reduce((q, m) => q + m, 0);
				if (f === 0 || f === POSES - 1) {
					put(base, null, f ? 2 : 0);
					put(base, mask, f ? 3 : 1);
				}
			}
			p.fought = Math.round(fought / POSES);
			p.strip = strip.toDataURL('image/png');
		}
	} finally {
		renderer.setPixelRatio(old.ratio);
		renderer.setSize(old.w / old.ratio, old.h / old.ratio, false);
	}
	return pairs;
}

const report = {};
try {
	const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
	page.on('pageerror', (e) => console.error('pageerror', e.message));
	const boot = async (room) => {
		await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=art-coplanar&room=${room}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
	};
	await boot('village');
	const targets =
		only ??
		(await page.evaluate(async () => {
			const { ROOMS } = await import('/src/systems/world/rooms/index.ts');
			return Object.keys(ROOMS);
		}));
	for (const target of targets) {
		const [room, state] = target.split(':');
		await boot(room);
		if (state) {
			await page.evaluate(
				([id, s]) => {
					const g = window.__game;
					Object.assign(g.ctx.kingdom.room(id), { stateId: s, changedInGeneration: 1 });
					g.do('reloadRoom');
				},
				[room, state],
			);
		}
		await page.waitForTimeout(800);
		const found = await page.evaluate(scanRoom, distance);
		console.log(`${target}: ${found.length} pair(s)`);
		for (const [i, f] of found.entries()) {
			const name = `${target.replace(':', '-')}-${i}.png`;
			await writeFile(`${outDir}/${name}`, Buffer.from(f.strip.split(',')[1], 'base64'));
			f.strip = name;
			console.log(`  fought ${String(f.fought).padStart(5)} px  ${String(f.cm2).padStart(7)} cm2${f.transparent ? ' see-through' : ''}  ${f.a}  |  ${f.self ? '(itself)' : f.b}  at ${f.at.join(',')}  ${name}`);
		}
		report[target] = found;
	}
	// One file per run: a run over a few rooms doesn't overwrite the full one.
	const file = `${outDir}/coplanar${only ? `-${only.join('-').replaceAll(':', '-')}` : ''}.json`;
	await writeFile(file, JSON.stringify(report, null, '\t'));
	console.log(`wrote ${file}`);
} finally {
	await browser.close();
	await server.close();
}
