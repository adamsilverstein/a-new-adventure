/**
 * Family readability at the real game camera (#21): one family's three heirs
 * as the game makes them, the same heir at three ages, each generation's heir
 * alone in the village, and the grandfather's chest clip frame by frame.
 *
 *   npm run art:family -- <outDir>          # default docs/pr-media/21
 *   ART_GAME_PORT=5304 node art-spike/scripts/family.mjs <outDir>
 *
 * Boots the game's Vite dev server (test flags work in dev) in headless,
 * muted Chromium at 1280x720, and drives window.__game.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2] ?? `${repo}docs/pr-media/21`;
const port = Number(process.env.ART_GAME_PORT ?? 5304);
await mkdir(out, { recursive: true });

const server = await createServer({ root: repo, configFile: `${repo}vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const notes = {};

/** A fresh page on a fresh kingdom, the heir in `room`. */
async function boot(kingdom, room = 'village', seed = 1) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
	page.on('pageerror', (e) => console.error('pageerror', e.message));
	await page.goto(`http://localhost:${port}/?seed=${seed}&skipIntro=1&fresh=1&kingdom=${kingdom}&room=${room}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
	return page;
}

const shot = async (page, name, clip) => {
	await page.screenshot({ path: `${out}/${name}.png`, ...(clip ? { clip } : {}) });
	console.log('shot', name);
};

/** Stand heirs in a row beside the player, posed, at the heir's in-game scale. Hides the player. */
async function lineup(page, looks, facing = 0.35) {
	return page.evaluate(
		async ([list, yaw]) => {
			const art = await import('/src/art/index.ts');
			const ctx = window.__game.ctx;
			ctx.time.speed = 0;
			// Stand them at the camera's look-at point, so they sit mid-screen like the heir does.
			const p = window.__game.camera.focus;
			ctx.scene.getObjectByName('heir-rig')?.traverse((o) => (o.visible = false));
			window.__lineup?.forEach((m) => ctx.scene.remove(m.group));
			window.__lineup = list.map(({ seed, generation, age }, i) => {
				const m = art.buildHeir(art.lookFor(seed, generation, age));
				m.group.scale.setScalar(1.15);
				m.group.position.set(p.x + (i - (list.length - 1) / 2) * 1.5, 0, p.z);
				m.group.rotation.y = yaw;
				m.pose('idle', 0.4);
				ctx.scene.add(m.group);
				return m;
			});
			// On-screen size at 720p: the whole heir, and the head (Head bone to the crown).
			ctx.scene.updateMatrixWorld(true);
			const cam = ctx.camera;
			const px = (v) => ((1 - v.clone().project(cam).y) / 2) * 720;
			const V = ctx.camera.position.constructor;
			return window.__lineup.map((m) => {
				const feet = m.group.getWorldPosition(new V());
				const top = feet.clone().setY(m.height * 1.15);
				const head = m.rig.bones.Head.getWorldPosition(new V());
				return {
					age: m.body.age,
					height: +(m.height * 1.15).toFixed(2),
					hair: m.body.hair,
					beard: m.body.beard,
					screenPx: Math.round(px(feet) - px(top)),
					headPx: Math.round(px(head) - px(top)),
				};
			});
		},
		[looks, facing],
	);
}

/** Pixel box round the screen-space centre of the lineup, for 1:1 crops. */
const CROP = { x: 440, y: 250, width: 400, height: 220 };

try {
	// 1. The family as the game makes it: generation 1 young, 2 adult, 3 old (generation/'s ageFor).
	{
		const page = await boot('family-lineup', 'well-yard');
		await page.waitForTimeout(800);
		notes.generations = await lineup(page, [
			{ seed: 1, generation: 1, age: 'young' },
			{ seed: 1, generation: 2, age: 'adult' },
			{ seed: 1, generation: 3, age: 'old' },
		]);
		await page.waitForTimeout(300);
		await shot(page, 'lineup-generations-720');
		await shot(page, 'lineup-generations-crop', CROP);
		await lineup(page, [{ seed: 1, generation: 1, age: 'young' }, { seed: 1, generation: 2, age: 'adult' }, { seed: 1, generation: 3, age: 'old' }], Math.PI + 0.35);
		await page.waitForTimeout(300);
		await shot(page, 'lineup-generations-back-crop', CROP);
		// 2. One person at three ages (the clip's "same face, older").
		await lineup(page, [
			{ seed: 1, generation: 1, age: 'young' },
			{ seed: 1, generation: 1, age: 'adult' },
			{ seed: 1, generation: 1, age: 'old' },
		]);
		await page.waitForTimeout(300);
		await shot(page, 'lineup-one-heir-three-ages-crop', CROP);
		// 3. Another kingdom's family beside this one: what tells families apart.
		await lineup(page, [
			{ seed: 1, generation: 2, age: 'adult' },
			{ seed: 7, generation: 2, age: 'adult' },
			{ seed: 42, generation: 2, age: 'adult' },
		]);
		await page.waitForTimeout(300);
		await shot(page, 'lineup-three-kingdoms-crop', CROP);
		await page.close();
	}

	// 4. Each generation's real heir alone in the village, as a player sees them.
	{
		const page = await boot('family-solo', 'village');
		for (const gen of [1, 2, 3]) {
			if (gen > 1) {
				await page.evaluate(() => window.__game.do('nextGeneration'));
				await page.waitForFunction((n) => window.__game.generation === n, gen, { timeout: 30_000 });
				if (await page.evaluate(() => window.__game.awaitingContinue !== null)) await page.evaluate(() => window.__game.do('continueRun'));
				await page.waitForFunction(() => window.__game.events.lastIndexOf('run:started') > window.__game.events.lastIndexOf('player:died'), null, { timeout: 30_000 });
			}
			await page.evaluate(() => window.__game.ctx.entities.player.teleport({ x: -4, y: 0, z: 1 }));
			await page.waitForTimeout(1500);
			await shot(page, `solo-gen${gen}-720`);
			await shot(page, `solo-gen${gen}-crop`, { x: 540, y: 230, width: 200, height: 200 });
		}
		await page.close();
	}

	// 5. The grandfather's chest: generation 1 hides the blade, generation 3 opens it.
	{
		const page = await boot('family-chest', 'village');
		const toChest = () =>
			page.evaluate(() => {
				const g = window.__game;
				g.do('enterRoom', 'old-shrine');
				const chest = g.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest');
				const { x, z } = chest.position();
				g.ctx.entities.player.teleport({ x: x - 0.9, y: 0, z: z + 0.9 });
			});
		await toChest();
		// Generation 1 kneels and hides it on arrival.
		await page.waitForTimeout(1600);
		await shot(page, 'chest-gen1-hiding');
		await page.waitForFunction(() => !window.__game.cinematic, null, { timeout: 20_000 });
		for (const gen of [2, 3]) {
			await page.evaluate(() => window.__game.do('nextGeneration'));
			await page.waitForFunction((n) => window.__game.generation === n, gen, { timeout: 30_000 });
			if (await page.evaluate(() => window.__game.awaitingContinue !== null)) await page.evaluate(() => window.__game.do('continueRun'));
			await page.waitForFunction(() => window.__game.events.lastIndexOf('run:started') > window.__game.events.lastIndexOf('player:died'), null, { timeout: 30_000 });
		}
		await toChest();
		await page.waitForTimeout(600);
		await shot(page, 'chest-gen3-before');
		const t0 = Date.now();
		await page.evaluate(() => {
			window.__game.press('interact');
			window.__game.step(2);
			window.__game.press('interact', false);
		});
		for (const [at, name] of [
			[700, 'chest-gen3-push'],
			[1500, 'chest-gen3-ancestor'],
			[2100, 'chest-gen3-placing'],
			[3500, 'chest-gen3-lift'],
		]) {
			await page.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
			await shot(page, name);
		}
		notes.chest = await page.evaluate(() => ({ cinematic: window.__game.cinematic, heir: window.__game.heir, generation: window.__game.generation }));
		await page.close();
	}
	await writeFile(`${out}/family-notes.json`, JSON.stringify(notes, null, '\t'));
	console.log(JSON.stringify(notes));
} finally {
	await browser.close();
	await server.close();
}
