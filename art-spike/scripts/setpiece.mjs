/**
 * Stills of the painted set pieces (D41): the generation card, the chest
 * close-up 2000 ms into the opening, and the Family tab's portraits with the
 * colour-safe setting off and on. Headless, muted Chromium at 1280x720.
 * ROOT points at another checkout (say, main) for the matching before shots.
 *
 *   ART_GAME_PORT=5428 [ROOT=/path/to/checkout] node art-spike/scripts/setpiece.mjs <outDir> <label>
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = process.env.ROOT ? `${process.env.ROOT.replace(/\/$/, '')}/` : fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2] ?? 'docs/pr-media/setpiece';
const label = process.argv[3] ?? 'after';
const port = Number(process.env.ART_GAME_PORT ?? 5428);
/** ONLY=card, ONLY=chest or ONLY=family shoots just that one, for iterating. */
const only = process.env.ONLY ?? null;
await mkdir(out, { recursive: true });

const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const url = (query) => `http://localhost:${port}/?seed=1&fresh=1&${query}`;

async function newPage() {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e.message));
	return page;
}

/** The painter loads in its own chunk; wait for it where this build has one. */
const settle = (page) =>
	page.waitForFunction(() => !window.__game.setPiece || window.__game.setPiece.painted, null, { timeout: 30_000 }).then(() => page.waitForTimeout(400));

try {
	// The generation card: no skipIntro, so it shows on boot.
	if (!only || only === 'card') {
		const page = await newPage();
		await page.goto(url(`title=0&kingdom=setpiece-card-${label}&room=village`));
		await page.waitForFunction(() => window.__game?.hud?.card, null, { timeout: 90_000 });
		await settle(page);
		await page.screenshot({ path: `${out}/card-${label}.png` });
		console.log('shot card', label, await page.evaluate(() => window.__game.setPiece ?? 'no set pieces'));
		await page.close();
	}

	// The chest: generation 1 hides, generation 3 opens.
	if (!only || only === 'chest') {
		const page = await newPage();
		await page.goto(url(`kingdom=setpiece-chest-${label}&skipIntro=1&room=village`));
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
		const toChest = () =>
			page.evaluate(() => {
				const g = window.__game;
				g.do('enterRoom', 'old-shrine');
				const chest = g.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest');
				const { x, z } = chest.position();
				g.ctx.entities.player.teleport({ x: x - 0.9, y: 0, z: z + 0.9 });
			});
		await toChest();
		await page.waitForFunction(() => window.__game.kingdom.stashes.length === 1, null, { timeout: 20_000 });
		await page.waitForFunction(() => !window.__game.cinematic, null, { timeout: 20_000 });
		for (const gen of [2, 3]) {
			await page.evaluate(() => window.__game.do('nextGeneration'));
			await page.waitForFunction((n) => window.__game.generation === n, gen, { timeout: 30_000 });
			if (await page.evaluate(() => window.__game.awaitingContinue !== null)) await page.evaluate(() => window.__game.do('continueRun'));
			await page.waitForFunction(() => window.__game.events.lastIndexOf('run:started') > window.__game.events.lastIndexOf('player:died'), null, { timeout: 30_000 });
		}
		await toChest();
		await page.waitForTimeout(600);
		const t0 = Date.now();
		await page.evaluate(() => {
			window.__game.press('interact');
			window.__game.step(2);
			window.__game.press('interact', false);
		});
		await page.waitForTimeout(Math.max(0, 2000 - (Date.now() - t0)));
		await page.evaluate(() => (window.__game.ctx.time.speed = 0));
		await page.waitForTimeout(200);
		await page.screenshot({ path: `${out}/chest-${label}.png` });
		console.log('shot chest', label, await page.evaluate(() => window.__game.setPiece ?? 'no set pieces'));
		await page.close();
	}

	// The Family tab after four heirs, colour-safe off and on.
	if (!only || only === 'family') {
		const page = await newPage();
		await page.goto(url(`kingdom=setpiece-family-${label}&skipIntro=1&room=village`));
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
		for (const gen of [2, 3, 4]) {
			await page.evaluate(() => window.__game.do('nextGeneration'));
			await page.waitForFunction((n) => window.__game.generation === n, gen, { timeout: 30_000 });
			if (await page.evaluate(() => window.__game.awaitingContinue !== null)) await page.evaluate(() => window.__game.do('continueRun'));
			await page.waitForFunction(() => window.__game.events.lastIndexOf('run:started') > window.__game.events.lastIndexOf('player:died'), null, { timeout: 30_000 });
		}
		for (const safe of [false, true]) {
			await page.evaluate((on) => window.__game.do('setSettings', { colourSafe: on }), safe);
			await page.evaluate(() => window.__game.do('openMenu', 'family'));
			await page.waitForFunction(() => window.__game.menuTab === 'family', null, { timeout: 10_000 });
			// Wait for every painted portrait, where this build paints them.
			await page.waitForFunction(() => !window.__game.familyPortraits || document.querySelectorAll('.family-portrait-painted').length >= 4, null, { timeout: 30_000 });
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${out}/family-${safe ? 'safe' : 'default'}-${label}.png` });
			console.log('shot family', safe ? 'colour-safe' : 'default', label, await page.evaluate(() => window.__game.familyPortraits ?? 'no portraits'));
			await page.evaluate(() => window.__game.do('closeMenu'));
			await page.waitForFunction(() => !window.__game.paused, null, { timeout: 10_000 });
			await page.waitForTimeout(300);
		}
		await page.close();
	}
} finally {
	await browser.close();
	await server.close();
}
