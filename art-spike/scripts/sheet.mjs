/**
 * Contact sheet for the src/art heir: young, adult and old at game distance
 * and at portrait distance, under the game's lights.
 *
 *   npm run art:capture                       # into art-spike/screenshots/sheet
 *   ART_SPIKE_PORT=5300 node art-spike/scripts/sheet.mjs <outDir>
 *
 * Every shot is 1:1 device pixels, so pixel counts are what a player gets.
 * `contact-sheet.png` is the one image to review; the rest are its tiles and
 * full frames.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.ART_SPIKE_PORT ?? 5191);
const out = process.argv[2] ?? `${root}screenshots/sheet`;
await mkdir(out, { recursive: true });

const server = await createServer({ configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const AGES = ['young', 'adult', 'old'];
/** Centre crop at 720p around a single heir at the origin (the game keeps the heir near screen centre). */
const CROP = { x: 580, y: 270, width: 120, height: 150 };

async function open(query, width = 1280, height = 720) {
	const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/sheet.html?${query}`);
	await page.waitForFunction(() => window.__sheet !== undefined);
	return page;
}

async function shot(page, name, { camera = 'game', clip = 'walk', t = 0.2, facing = 0.5, crop } = {}) {
	await page.evaluate(([c, f, a, tt]) => {
		window.__sheet.setCamera(c);
		window.__sheet.setFacing(f);
		window.__sheet.pose(a, tt);
	}, [camera, facing, clip, t]);
	const path = `${out}/${name}.png`;
	await page.screenshot({ path, ...(crop ? { clip: crop } : {}) });
	console.log('shot', name);
	return path;
}

const tiles = { game: [], back: [], portrait: [] };
try {
	// Single heir at a time: the in-game read, which is how a player sees them.
	for (const age of AGES) {
		const page = await open(`ages=${age}`);
		await shot(page, `single-${age}-720`, {});
		tiles.game.push(await shot(page, `single-${age}-crop`, { crop: CROP }));
		tiles.back.push(await shot(page, `single-${age}-crop-back`, { facing: Math.PI + 0.5, crop: CROP }));
		tiles.portrait.push(await shot(page, `portrait-${age}`, { camera: 'portrait', clip: 'idle', t: 0, facing: 0.2, crop: { x: 400, y: 0, width: 480, height: 720 } }));
		await page.close();
	}

	// The three together, for the family read and every clip.
	const line = await open('ages=young,adult,old');
	const stats = await line.evaluate(() => window.__sheet.stats());
	await shot(line, 'lineup-game-720', {});
	await shot(line, 'lineup-close-walk', { camera: 'close' });
	await shot(line, 'lineup-close-back', { camera: 'close', clip: 'idle', t: 0, facing: Math.PI + 0.5 });
	await shot(line, 'lineup-close-dash', { camera: 'close', clip: 'dash', t: 0.12 });
	await shot(line, 'lineup-close-attack', { camera: 'close', clip: 'attack', t: 0.19 });
	await shot(line, 'lineup-close-kneel', { camera: 'close', clip: 'kneel', t: 1.0, facing: 0.7 });
	await line.evaluate(() => window.__sheet.setArea('forest'));
	await shot(line, 'lineup-forest-720', {});
	await line.close();
	console.table(stats.map((s) => ({ ...s, clips: s.clips.join(','), height: s.height.toFixed(2) })));

	// Compose the contact sheet from the tiles.
	const img = async (p) => `data:image/png;base64,${(await readFile(p)).toString('base64')}`;
	const row = async (label, paths, w) =>
		`<div class="row"><div class="label">${label}</div>${(await Promise.all(paths.map(img))).map((src, i) => `<figure><img src="${src}" style="width:${w}px"><figcaption>${AGES[i]}</figcaption></figure>`).join('')}</div>`;
	const sheet = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1 });
	await sheet.setContent(`<!doctype html><style>
		body { margin: 0; padding: 16px; background: #241c24; color: #f2e6d0; font: 14px system-ui, sans-serif; width: max-content; }
		h1 { font-size: 16px; margin: 0 0 12px; }
		.row { display: flex; gap: 12px; align-items: flex-end; margin-bottom: 12px; }
		.label { width: 150px; opacity: 0.85; }
		figure { margin: 0; text-align: center; }
		img { display: block; image-rendering: pixelated; }
	</style><h1>src/art heir: young, adult, old (same family seed)</h1>
	${await row('Game distance, 720p, 1:1 pixels, 3x zoom', tiles.game, CROP.width * 3)}
	${await row('From behind, 720p, 3x zoom', tiles.back, CROP.width * 3)}
	${await row('Portrait', tiles.portrait, 320)}`);
	await sheet.screenshot({ path: `${out}/contact-sheet.png`, fullPage: true });
	console.log('shot contact-sheet');
} finally {
	await browser.close();
	await server.close();
}
