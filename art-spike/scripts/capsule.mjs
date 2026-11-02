/**
 * Steam capsule sketches (#23, #170): stills of the grandfather's-chest
 * opening from the real game, composed into the main, header and small
 * capsules with the title on top. Re-run after the chest scene changes.
 *
 *   npm run art:capsule -- <outDir>          # default docs/pr-media/23
 *   ART_GAME_PORT=5305 node art-spike/scripts/capsule.mjs <outDir>
 *
 * Boots the game's Vite dev server (test flags work in dev) in headless,
 * muted Chromium and drives window.__game. No game code is touched: the sim
 * is frozen with hit-stop and a wrapper around renderer.render swaps the
 * camera and grabs the canvas, so no HUD is in the shot. System fonts only.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2] ?? `${repo}docs/pr-media/23`;
const port = Number(process.env.ART_GAME_PORT ?? 5305);
await mkdir(out, { recursive: true });

/** Ms into OPEN_TIMING: the grandfather placing the blade, and the heir lifting it as it glows. */
const MOMENTS = { grandfather: 2000, glow: 4300 };
/** Camera offsets from the chest, and where it looks. `front` fills the frame; `capsule` leaves canopy for the title. */
const FRAMINGS = {
	front: { off: [0.6, 1.5, 3.4], look: [-0.3, 1.1, 0], fov: 40 },
	capsule: { off: [1.0, 2.0, 4.8], look: [-0.25, 1.55, 0], fov: 40 },
};
/** Stills render at 3200 x 1800; crops are [x, y, w, h] in those pixels, at each capsule's aspect. */
const CAPSULES = [
	{ name: 'capsule-main-a-grandfather', w: 1232, h: 706, still: 'grandfather-capsule', crop: [300, 60, 2700, 1547], title: 'top' },
	{ name: 'capsule-main-b-glow', w: 1232, h: 706, still: 'glow-capsule', crop: [300, 60, 2700, 1547], title: 'top' },
	{ name: 'capsule-header-a-grandfather', w: 920, h: 430, still: 'grandfather-capsule', crop: [250, 230, 2800, 1309], title: 'top' },
	{ name: 'capsule-small-a', w: 462, h: 174, still: 'grandfather-front', crop: [0, 500, 3200, 1205], title: 'fill' },
];

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.error('pageerror', e.message));

const save = (name, dataUrl) => writeFile(`${out}/${name}`, Buffer.from(dataUrl.split(',')[1], 'base64'));

/** A fresh kingdom whose heir stands at old-shrine's stash chest, the stash ready to open. */
async function stage(kingdom) {
	await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=${kingdom}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
	const atChest = () =>
		page.evaluate(() => {
			const g = window.__game;
			g.do('enterRoom', 'old-shrine');
			const chest = g.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest');
			const { x, z } = chest.position();
			g.ctx.entities.player.teleport({ x: x - 0.9, y: 0, z: z + 0.9 });
		});
	await atChest();
	await page.waitForFunction(() => window.__game.kingdom.stashes.length === 1);
	await page.waitForFunction(() => !window.__game.cinematic, null, { timeout: 15_000 });
	// Hand down until the heir the stash opens for.
	while (await page.evaluate(() => window.__game.generation < window.__game.kingdom.stashes[0].opensFrom)) {
		const next = await page.evaluate(() => window.__game.generation + 1);
		await page.evaluate(() => window.__game.do('nextGeneration'));
		await page.waitForFunction((n) => window.__game.generation === n, next);
		if (await page.evaluate(() => window.__game.awaitingContinue != null)) await page.evaluate(() => window.__game.do('continueRun'));
		await page.waitForFunction(() => window.__game.events.lastIndexOf('run:started') > window.__game.events.lastIndexOf('player:died'));
	}
	await atChest();
	await page.evaluate(() => {
		window.__game.step(30);
		const r = window.__game.ctx.renderer;
		const render = r.render.bind(r);
		r.render = (scene, cam) => {
			const o = window.__cam;
			if (o) {
				cam.position.set(...o.pos);
				cam.fov = o.fov;
				cam.updateProjectionMatrix();
				cam.lookAt(...o.look);
			}
			render(scene, cam);
			if (window.__grab) {
				window.__shot = r.domElement.toDataURL('image/png');
				window.__grab = false;
			}
		};
	});
}

const stills = {};
for (const [moment, ms] of Object.entries(MOMENTS)) {
	await stage(`capsule-${moment}-${Date.now()}`);
	const chest = await page.evaluate((ms) => {
		const g = window.__game;
		const c = g.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest');
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(Math.round(ms / (1000 / 60)) - 2);
		// Freeze the sim; frame() visuals and rendering keep going.
		g.ctx.time.hitStop(1e7);
		return c.position();
	}, ms);
	await page.waitForTimeout(300);
	for (const [framing, f] of Object.entries(FRAMINGS)) {
		await page.evaluate(
			({ f, c }) => {
				window.__cam = { pos: [c.x + f.off[0], f.off[1], c.z + f.off[2]], look: [c.x + f.look[0], f.look[1], c.z + f.look[2]], fov: f.fov };
				window.__grab = true;
			},
			{ f, c: chest },
		);
		await page.waitForFunction(() => window.__grab === false);
		stills[`${moment}-${framing}`] = await page.evaluate(() => window.__shot);
		console.log('still', moment, framing);
	}
}

// Compose on a blank page: canvas only, so nothing the game draws leaks in.
await page.goto('about:blank');
const files = await page.evaluate(
	async ({ CAPSULES, stills }) => {
		const SERIF = '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif';
		const ink = '#f6dc9a';
		const edge = '#1a120c';
		const load = async (url) => {
			const im = new Image();
			im.src = url;
			await im.decode();
			return im;
		};
		const canvas = (w, h) => {
			const c = document.createElement('canvas');
			c.width = w;
			c.height = h;
			const g = c.getContext('2d');
			g.imageSmoothingQuality = 'high';
			return [c, g];
		};
		/** "A NEW" small over "ADVENTURE". */
		const title = (g, lines, shadow) => {
			g.textAlign = 'center';
			g.lineJoin = 'round';
			for (const [t, s, x, y] of lines) {
				g.font = `700 ${s}px ${SERIF}`;
				if (shadow) {
					g.shadowColor = 'rgba(0,0,0,0.6)';
					g.shadowBlur = s * 0.2;
				}
				g.lineWidth = Math.max(3, s * (shadow ? 0.09 : 0.1));
				g.strokeStyle = edge;
				g.strokeText(t, x, y);
				g.shadowBlur = 0;
				g.fillStyle = ink;
				g.fillText(t, x, y);
			}
		};
		const files = {};
		for (const job of CAPSULES) {
			const im = await load(stills[job.still]);
			const { w: W, h: H } = job;
			const [c, g] = canvas(W, H);
			const [sx, sy, sw, sh] = job.crop;
			if (job.title === 'fill') {
				// Small capsule: the art is a dim backdrop and the logotype nearly fills it, as Steam asks.
				g.filter = 'blur(2px) brightness(0.5) saturate(0.8)';
				g.drawImage(im, sx, sy, sw, sh, -6, -6, W + 12, H + 12);
				g.filter = 'none';
				const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.6);
				vg.addColorStop(0, 'rgba(10,8,6,0)');
				vg.addColorStop(1, 'rgba(10,8,6,0.55)');
				g.fillStyle = vg;
				g.fillRect(0, 0, W, H);
				g.font = `700 100px ${SERIF}`;
				const size = Math.floor((100 * W * 0.95) / g.measureText('ADVENTURE').width);
				const small = Math.round(size * 0.62);
				const y2 = H * 0.9;
				title(g, [['A  NEW', small, W / 2, y2 - size * 0.86 - small * 0.12], ['ADVENTURE', size, W / 2, y2]], false);
			} else {
				g.drawImage(im, sx, sy, sw, sh, 0, 0, W, H);
				// A dark band at the top for the logotype, fading into the canopy.
				const sc = g.createLinearGradient(0, 0, 0, H * 0.42);
				sc.addColorStop(0, 'rgba(14,12,10,0.82)');
				sc.addColorStop(1, 'rgba(14,12,10,0)');
				g.fillStyle = sc;
				g.fillRect(0, 0, W, H * 0.42);
				const size = Math.round(H * 0.15);
				const small = Math.round(size * 0.48);
				const y1 = H * 0.06 + small;
				title(g, [['A  NEW', small, W / 2, y1], ['ADVENTURE', size, W / 2, y1 + size * 0.95]], true);
			}
			files[`${job.name}.png`] = c.toDataURL('image/png');
		}

		// Steam scales the small capsule to 184 x 69 and 120 x 45; check both, and show them at 4x.
		const small = await load(files['capsule-small-a.png']);
		const thumbs = [];
		for (const [w, h] of [[184, 69], [120, 45]]) {
			const [c, g] = canvas(w, h);
			g.drawImage(small, 0, 0, w, h);
			files[`capsule-small-a-${w}x${h}.png`] = c.toDataURL('image/png');
			thumbs.push(c);
		}
		const [sheet, sg] = canvas(184 * 4, (69 + 45) * 4 + 8);
		sg.fillStyle = '#222';
		sg.fillRect(0, 0, sheet.width, sheet.height);
		sg.imageSmoothingEnabled = false;
		sg.drawImage(thumbs[0], 0, 0, 184 * 4, 69 * 4);
		sg.drawImage(thumbs[1], 0, 69 * 4 + 8, 120 * 4, 45 * 4);
		files['small-thumbnails-4x.png'] = sheet.toDataURL('image/png');

		const front = await load(stills['grandfather-front']);
		const [rc, rg] = canvas(1600, 900);
		rg.drawImage(front, 0, 0, 1600, 900);
		files['still-recommended-2000ms-front.jpg'] = rc.toDataURL('image/jpeg', 0.85);
		return files;
	},
	{ CAPSULES, stills },
);
for (const [name, dataUrl] of Object.entries(files)) {
	await save(name, dataUrl);
	console.log('wrote', name);
}

await browser.close();
await server.close();
