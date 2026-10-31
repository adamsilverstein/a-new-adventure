/**
 * Look-dev spike captures: the same frames with the shipped look and with
 * `?look=amiga`, plus a resolution and palette matrix for the village, and
 * GPU frame time for each. Headless, muted Chromium at 1280x720.
 *
 *   ART_GAME_PORT=5304 node art-spike/scripts/lookdev.mjs [outDir]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2] ?? `${repo}docs/pr-media/lookdev`;
const port = Number(process.env.ART_GAME_PORT ?? 5304);
await mkdir(out, { recursive: true });

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const timings = [];
/** ONLY=card (or village, chest...) runs just that part, for iterating. */
const only = process.env.ONLY ?? null;
const want = (part) => !only || only.split(',').includes(part);

async function boot(look, query) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e.message));
	await page.goto(`http://localhost:${port}/?seed=1&fresh=1&kingdom=lookdev-${look}${look === 'amiga' ? '&look=amiga' : ''}&${query}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
	return page;
}

const shot = async (page, name) => {
	await page.screenshot({ path: `${out}/${name}.png` });
	console.log('shot', name);
};

/** Median ms per frame for the game's own render (look or not), GPU work included via a readback. */
async function frameMs(page) {
	return page.evaluate(async () => {
		const ctx = window.__game.ctx;
		const gl = ctx.renderer.getContext();
		const px = new Uint8Array(4);
		const runs = [];
		for (let r = 0; r < 5; r++) {
			await new Promise((res) => requestAnimationFrame(res));
			gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			const t0 = performance.now();
			for (let i = 0; i < 10; i++) {
				await new Promise((res) => requestAnimationFrame(res));
				gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
			}
			runs.push((performance.now() - t0) / 10);
		}
		runs.sort((a, b) => a - b);
		return +runs[2].toFixed(2);
	});
}

/** Render-only cost: the look's (or plain) render call timed in a tight loop with a readback. */
async function renderMs(page) {
	return page.evaluate(() => {
		const ctx = window.__game.ctx;
		const gl = ctx.renderer.getContext();
		const px = new Uint8Array(4);
		const look = window.__game.lookRender;
		const draw = () => (look ? look() : ctx.renderer.render(ctx.scene, ctx.camera));
		for (let i = 0; i < 5; i++) draw();
		gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
		const t0 = performance.now();
		for (let i = 0; i < 30; i++) {
			draw();
			gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
		}
		return +((performance.now() - t0) / 30).toFixed(2);
	});
}

const freeze = (page) => page.evaluate(() => (window.__game.ctx.time.speed = 0));

/** The scenes, each set up the same way for both looks. */
const SCENES = {
	async village(page) {
		await page.evaluate(() => window.__game.ctx.entities.player.teleport({ x: -4, y: 0, z: 1 }));
		await page.waitForTimeout(1500);
		await freeze(page);
	},
	async forest(page) {
		await page.evaluate(() => window.__game.do('enterRoom', 'forest-edge', 'south'));
		await page.waitForTimeout(1500);
		await freeze(page);
	},
	async fight(page) {
		await page.evaluate(() => {
			const g = window.__game;
			g.do('setSettings', { damageTaken: 0 });
			g.do('enterRoom', 'swarm-hive', 'west');
		});
		await page.waitForTimeout(400);
		await page.evaluate(() => {
			const g = window.__game;
			const swarm = g.ctx.entities.damageables.all().filter((d) => d.kind !== 'player' && d.kind !== 'breakable');
			const p = swarm[0]?.position();
			if (p) g.ctx.entities.player.teleport({ x: p.x + 1.6, y: 0, z: p.z + 0.8 });
		});
		await page.waitForTimeout(1200);
		await page.evaluate(() => {
			window.__game.press('attack');
			window.__game.step(1);
			window.__game.press('attack', false);
		});
		await page.waitForTimeout(120);
		await freeze(page);
	},
};

try {
	// Before and after, same frames, with timings.
	for (const [name, setup] of Object.entries(SCENES).filter(([n]) => want(n))) {
		for (const look of ['default', 'amiga']) {
			const page = await boot(look, 'skipIntro=1&room=village');
			await setup(page);
			await shot(page, `${name}-${look}`);
			timings.push({ scene: name, look, renderMs: await renderMs(page), frameMs: await frameMs(page) });
			if (name === 'village' && look === 'amiga') {
				// The resolution and palette matrix, same frame.
				for (const width of [320, 400, 480]) {
					for (const palette of ['amiga32', 'amiga64']) {
						await page.evaluate(([w, p]) => window.__game.do('setLook', { width: w, palette: p }), [width, palette]);
						await page.waitForTimeout(200);
						await shot(page, `village-amiga-${width}-${palette.slice(5)}`);
						timings.push({ scene: 'village', look: `amiga ${width} ${palette}`, renderMs: await renderMs(page) });
					}
				}
				await page.evaluate(() => window.__game.do('setLook', { outline: false }));
				await page.waitForTimeout(200);
				await shot(page, 'village-amiga-no-outline');
			}
			await page.close();
		}
	}

	// The chest moment: generation 1 hides, generation 3 opens; shots 2000 ms into the opening (#165's frame).
	for (const look of want('chest') ? ['default', 'amiga'] : []) {
		const page = await boot(look, 'skipIntro=1&room=village');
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
		await freeze(page);
		await shot(page, `chest-${look}`);
		timings.push({ scene: 'chest', look, renderMs: await renderMs(page) });
		await page.close();
	}

	// The generation card: no skipIntro, so the card shows on boot.
	for (const look of want('card') ? ['default', 'amiga'] : []) {
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
		await page.goto(`http://localhost:${port}/?seed=1&fresh=1&kingdom=lookdev-card-${look}&room=village${look === 'amiga' ? '&look=amiga' : ''}`);
		await page.waitForFunction(() => window.__game?.hud?.card, null, { timeout: 90_000 });
		await page.waitForTimeout(500);
		await shot(page, `card-${look}`);
		await page.close();
	}

	console.table(timings);
	await writeFile(`${out}/timings.json`, JSON.stringify(timings, null, '\t'));
} finally {
	await browser.close();
	await server.close();
}
