/**
 * The heir close up in every clip, to check the skinning: tears, limbs through cloth, the sword in
 * the hand. One sheet per age, in level and game-pitch views, plus a row of faces.
 *
 *   npm run art:heir -- <outDir>
 *   ART_SPIKE_PORT=5300 SEED=7 GENERATION=2 node art-spike/scripts/heir.mjs <outDir>
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.ART_SPIKE_PORT ?? 5191);
const out = process.argv[2] ?? `${root}screenshots/heir`;
const look = `seed=${process.env.SEED ?? 1}&generation=${process.env.GENERATION ?? 1}`;
await mkdir(out, { recursive: true });

const server = await createServer({ configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', '--use-angle=metal', '--ignore-gpu-blocklist'] });

const AGES = ['young', 'adult', 'old'];
/** [camera, clip, seconds, facing] */
const SHOTS = [
	['close', 'idle', 0, 0.4], ['close', 'idle', 0, Math.PI + 0.5], ['close', 'idle', 2.1, 0.4], ['close', 'walk', 0.17, 0.9], ['close', 'walk', 0.5, -0.9], ['close', 'walk', 0.2, Math.PI + 0.6],
	['close', 'dash', 0.14, 1.2], ['close', 'dash', 0.14, 3.8], ['close', 'attack', 0.11, 0.5], ['close', 'attack', 0.2, 0.5], ['close', 'attack', 0.2, 3.6], ['close', 'kneel', 1, 0.8],
	['above', 'idle', 0, 0.4], ['above', 'idle', 0, Math.PI + 0.5], ['above', 'walk', 0.2, 0.6], ['above', 'walk', 0.2, 3.7], ['above', 'attack', 0.2, 0.5], ['above', 'kneel', 1, 3.9],
];
const FACES = [0, 0.6, -1.4, Math.PI + 0.4];
const compose = async (page, tiles, columns) => {
	await page.setContent(`<body style="margin:0;background:#241c24;display:grid;gap:4px;width:max-content;grid-template-columns:repeat(${columns},max-content)">${tiles.map((t) => `<img src="data:image/png;base64,${t.toString('base64')}">`).join('')}</body>`);
	return page.screenshot({ fullPage: true, type: 'jpeg', quality: 88 });
};

try {
	const board = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1 });
	const faces = [];
	for (const age of AGES) {
		const page = await browser.newPage({ viewport: { width: 640, height: 640 }, deviceScaleFactor: 1 });
		page.on('pageerror', (e) => console.error('pageerror', e));
		await page.goto(`http://localhost:${port}/sheet.html?ages=${age}&${look}`);
		await page.waitForFunction(() => window.__sheet !== undefined);
		const take = async ([camera, clip, t, facing], crop) => {
			await page.evaluate(([c, a, s, f]) => {
				window.__sheet.setCamera(c);
				window.__sheet.setFacing(f);
				window.__sheet.pose(a, s);
			}, [camera, clip, t, facing]);
			return page.screenshot({ clip: crop });
		};
		const tiles = [];
		for (const s of SHOTS) tiles.push(await take(s, { x: 150, y: s[0] === 'above' ? 130 : 110, width: 340, height: 400 }));
		await writeFile(`${out}/poses-${age}.jpg`, await compose(board, tiles, 6));
		for (const f of FACES) faces.push(await take(['face', 'idle', 0, f], { x: 120, y: age === 'young' ? 240 : 80, width: 400, height: 400 }));
		console.log(age, JSON.stringify(await page.evaluate(() => window.__sheet.stats().map((s) => s.triangles))));
		await page.close();
	}
	await writeFile(`${out}/faces.jpg`, await compose(board, faces, FACES.length));
} finally {
	await browser.close();
	await server.close();
}
