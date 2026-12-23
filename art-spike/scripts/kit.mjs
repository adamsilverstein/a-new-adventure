/**
 * Contact sheet of every environment kit piece (#60), under the game's lights
 * at the game camera's pitch, with meshes (draw calls) and triangles per piece.
 *
 *   npm run art:kit                         # into art-spike/screenshots/kit
 *   ART_SPIKE_PORT=5300 node art-spike/scripts/kit.mjs <outDir>
 *   KIT_SET=river npm run art:kit -- <outDir>   # only the river kit (#266)
 *   KIT_SET=enemies npm run art:kit -- <outDir> # only the enemies, outlined as in play
 *   KIT_SET=guardians npm run art:kit -- <outDir> # the stag, the fawn and the troll in the beats of their fights
 *   KIT_SET=plants npm run art:kit -- <outDir>  # only trees, bushes and scatter, burnt ones too
 *   KIT_SET=villagers npm run art:kit -- <outDir> # only the villagers, front and back
 *   KIT_SET=props npm run art:kit -- <outDir>   # props and loot, chests shut and open
 *   KIT_PIECES='house,troll cairn' ...            # only these pieces
 *   ART_SWIFTSHADER=1 ...                       # software GL, as CI draws; the GPU is far lighter
 *   KIT_ZOOM=3 ...                              # close up, to check the detail
 */
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

/** The sheets KIT_SET can pick, by the name kit.ts lists them under, with their titles. */
const SETS = {
	river: 'src/art river kit (#266): every piece, game camera pitch, village light',
	enemies: 'enemies: every kind, outlined as in play, game camera pitch',
	guardians: 'guardians: each beat of the fight, outlined as in play, game camera pitch',
	props: 'props and loot: chests shut and open, game camera pitch',
	plants: 'trees, bushes and scatter, forest light, game camera pitch',
	villagers: 'villagers: every role, front and back, game camera pitch',
};

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.ART_SPIKE_PORT ?? 5191);
const out = process.argv[2] ?? `${root}screenshots/kit`;
await mkdir(`${out}/tiles`, { recursive: true });

const server = await createServer({ configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', ...(process.env.ART_SWIFTSHADER === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'])] });
const FOREST = new Set(['grove', 'tree line', 'hedge', 'bramble', 'rock', 'rock pile', 'stump', 'stump burnt', 'rotten log', 'standing stone', 'outcrop', 'planks', 'stream banks', 'shrine', 'stash chest', 'seal stone', 'pine', 'thicket', 'felled log', 'campfire', 'woodpile', 'tent']);

try {
	const page = await browser.newPage({ viewport: { width: 360, height: 300 }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/kit.html`);
	await page.waitForFunction(() => window.__kit !== undefined);
	const set = process.env.KIT_SET;
	const zoom = Number(process.env.KIT_ZOOM || 1);
	if (!(zoom > 0 && Number.isFinite(zoom))) throw new Error(`KIT_ZOOM must be a positive number, not "${process.env.KIT_ZOOM}"`);
	const pieces = process.env.KIT_PIECES?.split(',');
	const names = pieces ?? (await page.evaluate((k) => window.__kit[k], SETS[set] ? set : 'names'));
	const tiles = [];
	for (const name of names) {
		const area = FOREST.has(name) || (set === 'plants' && !name.includes('village')) ? 'forest' : 'village';
		const stats = await page.evaluate(([n, a, z]) => (window.__kit.show(n, a, z), window.__kit.stats()), [name, area, zoom]);
		const path = `${out}/tiles/${name.replace(/ /g, '-')}.png`;
		await page.screenshot({ path });
		tiles.push({ name, area, path, ...stats });
		console.log(name, JSON.stringify(stats));
	}
	const img = async (p) => `data:image/png;base64,${(await readFile(p)).toString('base64')}`;
	const cells = await Promise.all(tiles.map(async (t) => `<figure><img src="${await img(t.path)}"><figcaption><b>${t.name}</b> <span>${t.meshes} mesh${t.meshes === 1 ? '' : 'es'}, ${Math.round(t.triangles)} tris</span></figcaption></figure>`));
	// Wider for a long list: Chromium can't shoot a page much over 8,000 px tall.
	const columns = Math.max(4, Math.ceil(tiles.length / 22));
	const width = columns * 370 + 20;
	const sheet = await browser.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: 1 });
	await sheet.setContent(`<!doctype html><style>
		body { margin: 0; padding: 16px; background: #241c24; color: #f2e6d0; font: 13px system-ui, sans-serif; width: ${width - 32}px; }
		h1 { font-size: 16px; margin: 0 0 12px; }
		.grid { display: grid; grid-template-columns: repeat(${columns}, 360px); gap: 10px; }
		figure { margin: 0; }
		img { display: block; width: 360px; height: 300px; }
		figcaption { padding: 4px 2px; } span { opacity: 0.7; }
	</style><h1>${SETS[set] ?? 'src/art environment kit: every piece, game camera pitch, village or forest light'}</h1><div class="grid">${cells.join('')}</div>`);
	await sheet.screenshot({ path: `${out}/kit-sheet.png`, fullPage: true });
	console.log('shot kit-sheet');
} finally {
	await browser.close();
	await server.close();
}
