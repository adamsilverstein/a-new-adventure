import type { Page } from '@playwright/test';
import { buildShaders, expect, type GameHook, gotoGame, noPixels, test } from './game';
import { bootHeld } from './held-clock';

test.beforeEach(({ page }) => noPixels(page));

// How a slain guardian goes down, and how a seal breaks (#637). The clock is held, as in guardian-entrance.spec.ts.

type Hook = GameHook & {
	guardian: { form: string; state: string; x: number; z: number; hittable: boolean } | null;
	seal: { broken: boolean } | null;
	sealShow: { ms: number } | null;
	cinematic: string | null;
	camera: { position: { y: number } };
	player: { controllable: boolean };
	world: { living: { grown: boolean } | null };
	emit(type: string, payload: unknown): void;
	ctx: {
		kingdom: { get(): { guardians: Record<string, { slain: number; lastOutcome: string | null }> }; update(f: (k: { guardians: Record<string, unknown> }) => void): void };
		renderer: { info: { programs: { cacheKey: string }[] } };
		camera: { position: { x: number; y: number; z: number } };
		scene: { getObjectByName(name: string): { traverse(f: (o: { position: { toArray(): number[] }; quaternion: { toArray(): number[] } }) => void): void } | undefined };
		settings: { set(p: object): void };
		entities: { player: { object: { visible: boolean }; teleport(p: object): void } };
	};
};

/** For a test that doesn't look at the picture: CI draws in software, where a room's every frame is slow. */
const NOT_DRAWN = 'renderer=none';

/** Lets the room's grass come up, which it does over many frames, so its shader is not counted as the shot's. */
const settle = (page: Page) =>
	page.evaluate(async () => {
		const g = window.__game as Hook;
		// It doesn't grow while the clock stands still.
		window.__frameMs = 1;
		do await new Promise(requestAnimationFrame);
		while (g.world.living?.grown === false);
		for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
		window.__frameMs = 0;
	});

/** The last strike, on a guardian that kneels. */
const strike = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Hook;
		const { x, z } = g.guardian!;
		g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 1, knockback: 6 });
	});

/** Fights it down to its knees, until it can be struck. */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => window.__game!.do('enterRoom', 'guardian-glade'));
	await settle(page);
	await page.evaluate(async () => {
		const g = window.__game as Hook;
		const frame = () => new Promise(requestAnimationFrame);
		// Its entrance, whole.
		for (let i = 0; i < 60 && g.cinematic; i++) g.step(6);
		const swing = (damage: number) => {
			const { x, z } = g.guardian!;
			g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage, knockback: 6 });
		};
		for (let i = 0; i < 2400 && g.guardian!.state !== 'kneel'; i++) {
			if (['recover', 'dazed', 'skid'].includes(g.guardian!.state)) swing(100);
			else {
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
		g.ctx.entities.player.teleport({ x: g.guardian!.x - 1.6, y: 0, z: g.guardian!.z + 2.4 });
		for (let i = 0; i < 60 && !g.guardian!.hittable; i++) g.step(2);
		for (let i = 0; i < 4; i++) await frame();
	});
}

/** And lands the last strike. The shot has begun by the time this returns. */
async function slay(page: Page): Promise<void> {
	await bringLow(page);
	await strike(page);
	expect(await page.evaluate(() => (window.__game as Hook).guardian!.state)).toBe('fallen');
}

const state = (page: Page) =>
	page.evaluate(async () => {
		const g = window.__game as Hook;
		await new Promise(requestAnimationFrame);
		const shown = (s: string) => document.querySelector(s)?.checkVisibility({ visibilityProperty: true }) ?? false;
		return { cinematic: g.cinematic, heir: g.ctx.entities.player.object.visible, words: shown('.hud-guardian-outcome'), hearts: shown('.hud-tl'), bands: shown('.guardian-title') };
	});

/** Shaders built while `on` says the shot runs, stepping it through. */
const lateShaders = (page: Page) =>
	page.evaluate(async () => {
		const g = window.__game as Hook;
		const had = new Set(g.ctx.renderer.info.programs.map((p) => p.cacheKey));
		const late: string[] = [];
		window.__frameMs = 66;
		for (let i = 0; i < 400 && g.cinematic; i++) {
			await new Promise(requestAnimationFrame);
			for (const { cacheKey } of g.ctx.renderer.info.programs) {
				if (had.has(cacheKey)) continue;
				had.add(cacheKey);
				late.push(cacheKey.slice(0, 80));
			}
		}
		window.__frameMs = 0;
		return late;
	});

test('the stag goes down with nothing said until it lies still, and no shader is built', async ({ page }) => {
	// Every frame here is drawn, and CI draws in software.
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 320, height: 180 });
	await bootHeld(page, 'fall-stag');
	await slay(page);
	await buildShaders(page);
	expect(await state(page)).toEqual({ cinematic: 'guardian-fall', heir: true, words: false, hearts: false, bands: true });
	expect(await lateShaders(page)).toEqual([]);
	expect(await state(page)).toEqual({ cinematic: null, heir: true, words: true, hearts: true, bands: false });
});

test('a press skips the fall, and leaving the room ends it', async ({ page }) => {
	await bootHeld(page, 'fall-skip', NOT_DRAWN);
	await slay(page);
	await page.evaluate(() => {
		const g = window.__game!;
		g.step(30);
		g.press('attack', true);
		g.step(2);
		g.press('attack', false);
		g.step(48);
	});
	expect(await state(page)).toMatchObject({ cinematic: null, words: true, bands: false });
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	expect(await state(page)).toMatchObject({ cinematic: null, hearts: true, bands: false });
});

test('the body waits in a pause, as its shot does', async ({ page }) => {
	await bootHeld(page, 'fall-pause', NOT_DRAWN);
	await slay(page);
	const seen = await page.evaluate(async () => {
		const g = window.__game as Hook;
		const run = async (frames: number) => {
			window.__frameMs = 33;
			for (let i = 0; i < frames; i++) await new Promise(requestAnimationFrame);
			window.__frameMs = 0;
			await new Promise(requestAnimationFrame);
			const pose: number[] = [];
			g.ctx.scene.getObjectByName('guardian:old-stag')!.traverse((o) => void pose.push(...o.position.toArray(), ...o.quaternion.toArray()));
			return pose.join();
		};
		await run(24);
		g.press('pause', true);
		await run(2);
		g.press('pause', false);
		const paused = await run(2);
		const later = await run(60);
		document.querySelector<HTMLButtonElement>('#menu-resume')!.click();
		await run(4);
		return { still: later === paused, goesOn: (await run(12)) !== later, cinematic: g.cinematic };
	});
	expect(seen).toEqual({ still: true, goesOn: true, cinematic: 'guardian-fall' });
});

// The stag's fawn, and the shorter fall a family gets that has seen one like it.
for (const [name, slain, form, lasts] of [
	["the fawn's first fall", 1, 'fawn', 4400],
	['a later, shorter fall', 2, 'fawn', 2900],
] as const) {
	const down = async (page: Page, kingdom: string) => {
		await bootHeld(page, kingdom, NOT_DRAWN);
		await page.evaluate((slain) => {
			const g = window.__game as Hook;
			// The last blow's shake is no part of the path.
			g.ctx.settings.set({ screenShake: 0 });
			const deeds = Array.from({ length: slain }, (_, i) => ({ generation: i + 1, heirName: 'A', outcome: 'slain' }));
			g.ctx.kingdom.update((k) => {
				k.guardians['old-stag'] = { met: [1], fought: slain, spared: 0, slain, paid: 0, gifted: false, lastOutcome: 'slain', disposition: 'hostile', deeds };
			});
		}, slain);
		await slay(page);
		expect(await page.evaluate(() => (window.__game as Hook).guardian!.form)).toBe(form);
	};

	test(`${name}: the camera never jumps, and it ends on time`, async ({ page }) => {
		await down(page, `fall-steady-${slain}`);
		const seen = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const at = () => ({ ...g.ctx.camera.position });
			window.__frameMs = 1000 / 60;
			await new Promise(requestAnimationFrame);
			await new Promise(requestAnimationFrame);
			let was = at();
			let most = 0;
			let ms = 0;
			// And a little past the end, into play.
			for (let after = 0; after < 20 && ms < 8000; after += g.cinematic ? 0 : 1) {
				await new Promise(requestAnimationFrame);
				if (g.cinematic) ms += 1000 / 60;
				const now = at();
				most = Math.max(most, Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z));
				was = now;
			}
			window.__frameMs = 0;
			return { most, ms };
		});
		expect(seen.most).toBeLessThan(0.75);
		expect(Math.abs(seen.ms - lasts - 750), 'and the way back').toBeLessThan(60);
		expect(await state(page)).toMatchObject({ cinematic: null, words: true, hearts: true, bands: false });
	});

	test(`${name}: a press skips it`, async ({ page }) => {
		await down(page, `fall-press-${slain}`);
		await page.evaluate(() => {
			const g = window.__game!;
			g.step(30);
			g.press('attack', true);
			g.step(2);
			g.press('attack', false);
			g.step(48);
		});
		expect(await state(page)).toMatchObject({ cinematic: null, words: true, bands: false });
	});

	test(`${name}: leaving mid-fall gives the screen back`, async ({ page }) => {
		await down(page, `fall-out-${slain}`);
		await page.evaluate(() => {
			window.__game!.step(60);
			window.__game!.do('enterRoom', 'village');
		});
		expect(await state(page)).toMatchObject({ cinematic: null, heir: true, hearts: true, bands: false });
	});
}

test('leaving mid-fall gives the screen back', async ({ page }) => {
	await bootHeld(page, 'fall-leave', NOT_DRAWN);
	await slay(page);
	await page.evaluate(() => {
		window.__game!.step(60);
		window.__game!.do('enterRoom', 'village');
	});
	expect(await state(page)).toMatchObject({ cinematic: null, heir: true, hearts: true, bands: false });
});

for (const [when, order] of [
	['the heir dies while it falls', ['strike', 'wait', 'die']],
	['it is slain while the heir falls', ['die', 'wait', 'strike']],
	['both fall at once', ['strike', 'die']],
] as const) {
	test(`${when}: the heir's death is the one shot, and the next heir plays on`, async ({ page }) => {
		await bootHeld(page, `fall-both-${order.join('-')}`, NOT_DRAWN);
		await bringLow(page);
		for (const what of order) {
			if (what === 'strike') await strike(page);
			else if (what === 'die') await page.evaluate(() => window.__game!.do('damagePlayer', 99));
			else
				await page.evaluate(async () => {
					window.__frameMs = 33;
					for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
					window.__frameMs = 0;
				});
		}
		expect(await page.evaluate(() => (window.__game as Hook).guardian!.state)).toBe('fallen');
		expect(await state(page)).toMatchObject({ cinematic: null, heir: true, bands: false });
		const next = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const shots = new Set<string | null>();
			window.__frameMs = 33;
			for (let i = 0; i < 900 && !(g.generation === 2 && g.player.controllable); i++) {
				if (g.generation === 1) shots.add(g.cinematic);
				if (i % 20 < 2) g.press('interact', i % 20 === 0);
				await new Promise(requestAnimationFrame);
			}
			g.press('interact', false);
			for (let i = 0; i < 60; i++) await new Promise(requestAnimationFrame);
			window.__frameMs = 0;
			return { shots: [...shots], generation: g.generation, controllable: g.player.controllable, up: g.camera.position.y };
		});
		expect(next).toMatchObject({ shots: [null], generation: 2, controllable: true });
		expect(Math.abs(next.up - 13)).toBeLessThan(0.3);
		expect(await state(page)).toMatchObject({ cinematic: null, heir: true, hearts: true, bands: false });

		// The family did it, whoever lived: the stag is gone and its fawn keeps the glade, after a reload too.
		const met = () =>
			page.evaluate(() => {
				const g = window.__game as Hook;
				const { slain, lastOutcome } = g.ctx.kingdom.get().guardians['old-stag']!;
				g.do('enterRoom', 'guardian-glade');
				g.step(5);
				return { generation: g.generation, slain, lastOutcome, form: g.guardian!.form };
			});
		const won = { generation: 2, slain: 1, lastOutcome: 'slain', form: 'fawn' };
		expect(await met()).toEqual(won);
		await gotoGame(page, page.url().replace('&fresh=1', ''));
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		expect(await met()).toEqual(won);
	});
}

test('the seal breaks without building a shader, and the hearts wait for it', async ({ page }) => {
	// Every frame here is drawn, and CI draws in software.
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 320, height: 180 });
	await bootHeld(page, 'fall-seal');
	await page.evaluate(async () => {
		const g = window.__game as Hook;
		g.ctx.kingdom.update((k) => {
			k.guardians['old-stag'] = { met: [1], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'spared', disposition: 'friendly', deeds: [] };
		});
		g.do('enterRoom', 'guardian-glade');
		g.step(5);
		g.do('enterRoom', 'seal-stone');
	});
	// In at the door, whose light it sees on the way.
	await settle(page);
	await buildShaders(page);
	await page.evaluate(async () => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.2 });
		for (let i = 0; i < 12; i++) {
			g.step(2);
			await new Promise(requestAnimationFrame);
		}
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
	});
	expect(await state(page)).toMatchObject({ cinematic: 'seal-break:kneel', hearts: false, bands: true });
	expect(await lateShaders(page)).toEqual([]);
	expect(await state(page)).toMatchObject({ cinematic: null, hearts: true, bands: false });
});

test.describe('with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });
	test('the fall is one still picture', async ({ page }) => {
		await bootHeld(page, 'fall-calm', NOT_DRAWN);
		await slay(page);
		const seen = await page.evaluate(async () => {
			const g = window.__game as Hook;
			await new Promise(requestAnimationFrame);
			const at: string[] = [];
			window.__frameMs = 100;
			while (g.cinematic) {
				await new Promise(requestAnimationFrame);
				if (g.cinematic) at.push(JSON.stringify(g.ctx.camera.position));
			}
			window.__frameMs = 0;
			return { frames: at.length, places: new Set(at).size };
		});
		expect(seen.frames).toBeGreaterThan(3);
		expect(seen.places).toBe(1);
	});
});
