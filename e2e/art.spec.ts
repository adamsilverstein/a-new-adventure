import type { Page } from '@playwright/test';
import { bootGame, buildShaders, expect, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

test('the village boots under the art library lights', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'art-lights');
	const scene = await page.evaluate(() => {
		const ctx = window.__game!.ctx as { scene: { userData: Record<string, unknown>; getObjectByName(n: string): { type: string } | undefined } };
		const type = (n: string) => ctx.scene.getObjectByName(n)?.type ?? null;
		return { area: ctx.scene.userData.lighting, sun: type('sun'), sky: type('sky') };
	});
	expect(scene).toEqual({ area: 'village', sun: 'DirectionalLight', sky: 'HemisphereLight' });
	expect(errors).toEqual([]);
});

test('forest rooms switch to the forest light and back', async ({ page }) => {
	await bootGame(page, 'art-forest-light');
	const lighting = () => page.evaluate(() => (window.__game!.ctx as { scene: { userData: { lighting?: string } } }).scene.userData.lighting);
	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge', 'south'));
	expect(await lighting()).toBe('forest');
	await page.evaluate(() => window.__game!.do('enterRoom', 'village', 'east'));
	expect(await lighting()).toBe('village');
});

test('a relic over a pit that opened later rests on a mound (QA P2)', async ({ page }) => {
	await bootGame(page, 'art-relic-mound');
	const mound = await page.evaluate(() => {
		const g = window.__game! as unknown as {
			ctx: { kingdom: { room(id: string): { stateId: string }; update(f: (s: { relics: unknown[] }) => void): void }; scene: { getObjectByName(n: string): unknown } };
			do(a: string, ...args: unknown[]): unknown;
		};
		g.ctx.kingdom.room('pot-corridor').stateId = 'collapsed';
		g.ctx.kingdom.update((s) => s.relics.push({ id: 'relic-test', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, coins: 5, generation: 1, heirName: 'Test' }));
		g.do('enterRoom', 'pot-corridor', 'west');
		return g.ctx.scene.getObjectByName('relic-mound:relic-test') !== undefined;
	});
	expect(mound).toBe(true);
});

test('the rotten log takes hits along its length, not from 1.5 m in front of it', async ({ page }) => {
	await bootGame(page, 'art-log-hits');
	const swingFrom = (z: number) =>
		page.evaluate((at) => {
			const g = window.__game! as unknown as {
				ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } }; damageables: { get(id: string): { health: number } | undefined } } };
				do(a: string, ...args: unknown[]): unknown;
				press(a: string, down?: boolean): void;
				step(n?: number): void;
			};
			if (g.ctx.entities.damageables.get('fallen-oak:rotten-log') === undefined) g.do('enterRoom', 'fallen-oak', 'west');
			const log = () => g.ctx.entities.damageables.get('fallen-oak:rotten-log')!.health;
			const before = log();
			// The log lies along x at (5.5, 0); stand south of it, facing it, and swing once.
			g.ctx.entities.player.teleport({ x: 5.5, y: 0, z: at });
			g.ctx.entities.player.facing.set(0, 0, -1);
			g.press('attack');
			g.step(1);
			g.press('attack', false);
			g.step(30);
			return before - log();
		}, z);
	expect(await swingFrom(2.6)).toBe(0);
	expect(await swingFrom(1.3)).toBeGreaterThan(0);
});

test('the cracked wall takes hits along its face, not from 1.5 m in front of it', async ({ page }) => {
	await bootGame(page, 'art-wall-hits', 'room=cracked-wall');
	const swingFrom = (x: number, z: number) =>
		page.evaluate(
			([px, pz]) => {
				const g = window.__game! as unknown as {
					ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } }; damageables: { get(id: string): { health: number } | undefined } } };
					press(a: string, down?: boolean): void;
					step(n?: number): void;
				};
				const wall = () => g.ctx.entities.damageables.get('cracked-wall:cracked')!.health;
				const before = wall();
				// The wall runs along x at (0, -2); stand south of it, facing it, and swing once.
				g.ctx.entities.player.teleport({ x: px, y: 0, z: pz });
				g.ctx.entities.player.facing.set(0, 0, -1);
				g.press('attack');
				g.step(1);
				g.press('attack', false);
				g.step(30);
				return before - wall();
			},
			[x, z],
		);
	expect(await swingFrom(0, 0.6)).toBe(0);
	// Near its end, where a centred circle would barely reach, the face still takes the hit.
	expect(await swingFrom(1.3, -0.7)).toBeGreaterThan(0);
});

test('the log measures a hit from the attack, not from where the heir stands', async ({ page }) => {
	await bootGame(page, 'art-log-origin');
	const hit = await page.evaluate(() => {
		const g = window.__game! as unknown as {
			ctx: { entities: { player: { teleport(p: object): void }; damageables: { get(id: string): { health: number } | undefined } } };
			do(a: string, ...args: unknown[]): unknown;
			emit(type: string, payload: unknown): void;
		};
		g.do('enterRoom', 'fallen-oak', 'west');
		// The heir stands far from the log; the swing itself lands at the log's east end, as a spell's would.
		g.ctx.entities.player.teleport({ x: -6, y: 0, z: 4 });
		const before = g.ctx.entities.damageables.get('fallen-oak:rotten-log')!.health;
		g.emit('player:attack', { origin: { x: 6.8, y: 0.5, z: 0.9 }, direction: { x: 0, y: 0, z: -1 }, radius: 0.5, damage: 1, knockback: 0 });
		return before - g.ctx.entities.damageables.get('fallen-oak:rotten-log')!.health;
	});
	expect(hit).toBeGreaterThan(0);
});

test('re-entering rooms and smashing props never grows GPU geometry', async ({ page }) => {
	await bootGame(page, 'art-no-leak');
	await buildShaders(page);
	const counts = await page.evaluate(async () => {
		const g = window.__game! as unknown as {
			ctx: { renderer: { info: { memory: { geometries: number } } } | null; entities: { damageables: { get(id: string): { onDeath?(): void } | undefined } } };
			do(a: string, ...args: unknown[]): unknown;
			world: { living: { grown: boolean } | null };
		};
		const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		// The camera eases after the heir, so an exit chevron can come into view, and upload, a few frames late.
		// Grass comes up over several frames too, and a slow machine needs many. Count once both have settled.
		const settle = async () => {
			while (g.world.living?.grown === false) await frame();
			await new Promise((r) => setTimeout(r, 1000));
			await frame();
		};
		const out: number[] = [];
		// Kit pieces are cached and shared between visits; everything else a room builds is freed when it unloads
		// or, for a smashed prop, at once. So after the first lap the count holds steady.
		for (let lap = 0; lap < 3; lap++) {
			g.do('enterRoom', 'pot-corridor', 'west');
			await frame();
			g.do('enterRoom', 'village', 'east');
			g.ctx.entities.damageables.get('village:pot-1')?.onDeath?.();
			await settle();
			out.push(g.ctx.renderer!.info.memory.geometries);
		}
		return out;
	});
	expect(counts[2]).toBeLessThanOrEqual(counts[1]!);
	expect(counts[1]).toBeLessThanOrEqual(counts[0]! + 2);
});

type Living = { hidden: number; clippings: number };
const living = (page: Page) => page.evaluate(() => (window.__game as unknown as { world: { living: Living | null } }).world.living);
/** The village with its grass, in a window small enough for a runner that draws in software. */
async function grassyVillage(page: Page, kingdom: string): Promise<void> {
	await page.setViewportSize({ width: 480, height: 270 });
	await bootGame(page, kingdom);
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
}

test('grass stays off a warning while the game is slow or stopped', async ({ page }) => {
	await grassyVillage(page, 'art-grass-warning');
	const setSpeed = (speed: number) => page.evaluate((s) => void ((window.__game as unknown as { ctx: { time: { speed: number } } }).ctx.time.speed = s), speed);
	await setSpeed(0.25);
	await page.evaluate(() => (window.__game as unknown as { emit(type: string, payload: unknown): void }).emit('enemy:telegraph', { id: 'test-rusher', position: { x: 4.5, y: 0, z: -1.5 }, durationMs: 550 }));
	// Past the 0.8 s it would last in real time, and short of the 2.2 s the wind-up takes.
	await page.waitForTimeout(1300);
	expect((await living(page))!.hidden).toBeGreaterThan(0);
	await setSpeed(0);
	await page.waitForTimeout(1200);
	expect((await living(page))!.hidden).toBeGreaterThan(0);
	await setSpeed(1);
	await expect.poll(async () => (await living(page))!.hidden).toBe(0);
});

test('cutting grass follows reduced motion at once, and blades stay behind in their room', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await grassyVillage(page, 'art-grass-motion');
	// The swing is measured from the heir, so stand them in the long grass and never twice in the same place.
	const swing = (x: number) =>
		page.evaluate((at) => {
			const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: unknown): void } } }; emit(type: string, payload: unknown): void; world: { living: { clippings: number } } };
			g.ctx.entities.player.teleport({ x: at, y: 0, z: -1.5 });
			g.emit('player:attack', { origin: { x: at + 1, y: 0.5, z: -1.5 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 0, knockback: 0 });
			return g.world.living.clippings;
		}, x);
	/** Set reduced motion, and wait the frame or two it takes the browser to tell the page. */
	const reduce = async (on: boolean) => {
		await page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
		await page.waitForFunction((want) => matchMedia('(prefers-reduced-motion: reduce)').matches === want, on);
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
	};
	expect(await swing(3.5)).toBeGreaterThan(0);
	await reduce(true);
	// Blades already in the air go too, but they settle by themselves in about a second, too soon to tell here: living.test.ts has that.
	expect(await swing(5.2)).toBe(0);
	await reduce(false);
	expect(await swing(6.9)).toBeGreaterThan(0);
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	expect((await living(page))?.clippings ?? 0).toBe(0);
});
