/**
 * Screenshot the real game's village under the current lighting, for before
 * and after comparisons of the art library's look.
 *
 *   node art-spike/scripts/village.mjs [outDir] [prefix]
 *   ART_GAME_PORT=5302 node art-spike/scripts/village.mjs docs/pr-media/51 after
 *
 * Boots the game's own Vite dev server (test flags work in dev), waits for the
 * village, then takes a few fixed views at 1280x720. When src/art exists it
 * also stands the three parametric heirs (young, adult, old) beside the
 * game's heir, so they are judged on the game's floor and under its lights.
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const outDir = process.argv[2] ?? `${repo}art-spike/screenshots/village`;
const prefix = process.argv[3] ?? 'village';
const port = Number(process.env.ART_GAME_PORT ?? 5302);
await mkdir(outDir, { recursive: true });

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** Views: where to stand the heir. The camera follows the heir, so this frames the shot. */
const VIEWS = [
	['spawn', null],
	['square', { x: 0, y: 0, z: 2 }],
	['road', { x: 4, y: 0, z: -3 }],
];

try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e));
	await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=art-capture`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 60_000 });
	const withHeirs = await page.evaluate(async () => {
		try {
			const art = await import('/src/art/index.ts');
			const ctx = window.__game.ctx;
			const p = ctx.entities.player.position;
			const models = ['young', 'adult', 'old'].map((age, i) => {
				const m = art.buildHeir(art.lookFor(1, i + 1, age));
				m.group.position.set(p.x + 1.6 + i * 1.1, 0, p.z + 0.6);
				m.group.rotation.y = 0.35;
				ctx.scene.add(m.group);
				// Frozen mid-stride, like the contact sheet.
				m.pose('walk', 0.2);
				return m;
			});
			window.__artCapture = { models };
			return true;
		} catch (e) {
			console.warn('no src/art heirs', e);
			return false;
		}
	});
	for (const [name, at] of VIEWS) {
		await page.evaluate((pos) => {
			const g = window.__game;
			if (pos) g.ctx.entities.player.teleport(pos);
			const cap = window.__artCapture;
			if (cap) {
				const p = g.ctx.entities.player.position;
				cap.models.forEach((m, i) => m.group.position.set(p.x + 1.6 + i * 1.1, 0, p.z + 0.6));
			}
		}, at);
		// Let the follow camera settle.
		await page.waitForTimeout(1500);
		await page.screenshot({ path: `${outDir}/${prefix}-${name}.png` });
		console.log('shot', `${prefix}-${name}`, withHeirs ? '(with heirs)' : '');
	}
} finally {
	await browser.close();
	await server.close();
}
