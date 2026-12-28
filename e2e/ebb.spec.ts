import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test, type GameHook } from './game';

/** The river draws back (#588): the event from its first sign to the river's return, and every way it can be cut short. */

type Hook = GameHook & {
	ebb: { armed: string | null; phase: string | null; t: number; head: number | null; opened: boolean; hurt: boolean; close: boolean; carried: boolean; last: number | null; seen: Record<string, number>; stage: { warm: boolean; drops: number; fish: number; wave: boolean } | null };
	pouch: number;
	world: { falls: number; doors: { id: string; blocked: boolean }[] };
	emit(type: string, payload: unknown): void;
	ctx: {
		time: { speed: number };
		renderer: { info: { programs: { cacheKey: string }[]; memory: { geometries: number } } };
		bus: { emit(type: string, payload: unknown): void; on(type: string, f: (p: never) => void): void };
		scene: { getObjectByName(name: string): unknown };
		physics: { world: { colliders: { len(): number } } };
		entities: { ground: unknown; player: { teleport(p: object): void; controllable: boolean; position: { x: number; y: number; z: number } } };
	};
};

const game = <T>(page: Page, f: (g: Hook) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.__game)`) as Promise<T>;

/** In the room with the event armed, the heir on the bank, everything drawn once. `pixels`: for a test that looks at the picture. */
async function boot(page: Page, kingdom: string, query = '', pixels = false): Promise<void> {
	if (!pixels) await noPixels(page);
	await page.setViewportSize({ width: 320, height: 180 });
	await bootGame(page, kingdom, `room=willow-gate${query}`);
	await game(page, (g) => {
		g.do('clearEnemies');
		g.do('armEbb');
		g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
	});
	await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
}

test('a life that has met an ambush sees no river draw back', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 180 });
	await bootGame(page, 'ebb-other', 'room=willow-gate');
	const armed = await page.evaluate(async () => {
		const g = window.__game as Hook;
		const visit = async () => {
			g.do('enterRoom', 'stepping-stones');
			g.do('enterRoom', 'willow-gate', 'east');
			// On a slow machine whoever lives here has time to kill the heir, and the next one may see it.
			g.do('clearEnemies');
			for (let i = 0; i < 20 && !g.ebb.armed; i++) await new Promise((r) => setTimeout(r, 250));
			return g.ebb.armed;
		};
		const before = await visit();
		// Birds up and eyes in the hedge already: nothing else may start here now.
		g.emit('surprise:warned', { event: 'ambush', roomId: 'willow-gate', seconds: 2 });
		const warned = g.ebb.armed;
		await visit();
		g.emit('surprise:started', { event: 'ambush', roomId: 'willow-gate', generation: 1 });
		return [before, warned, g.ebb.armed, await visit(), g.generation];
	});
	expect(armed).toEqual(['willow-gate', null, null, null, 1]);
});

/** Start it and play on to a phase. */
const playTo = (page: Page, phase: string) =>
	page.evaluate((phase) => {
		const g = window.__game as Hook;
		if (!g.ebb.phase) g.do('startEbb');
		for (let i = 0; i < 60 * 30 && g.ebb.phase !== phase; i++) g.step(1);
		return g.ebb.phase;
	}, phase);

const put = (page: Page, x: number, z: number) => page.evaluate(([x, z]) => (window.__game as Hook).ctx.entities.player.teleport({ x, y: 0, z }), [x, z] as const);

test('it comes on a second visit, by itself, and a reload in the middle of it is not another', async ({ page }) => {
	test.slow();
	await page.setViewportSize({ width: 320, height: 180 });
	await bootGame(page, 'ebb-comes', 'room=willow-gate');
	expect(await game(page, (g) => [g.ebb.seen['willow-gate'], g.ebb.armed])).toEqual([1, null]);
	await game(page, (g) => {
		g.do('enterRoom', 'stepping-stones');
		g.do('enterRoom', 'willow-gate', 'east');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2 });
	});
	await page.waitForFunction(() => (window.__game as Hook).ebb.phase !== null);
	expect(await game(page, (g) => g.events.includes('surprise:started'))).toBe(true);
	// Without ?fresh, which would wipe the save.
	await page.goto('/?seed=1&skipIntro=1&kingdom=ebb-comes&room=village');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	expect(await game(page, (g) => [g.ebb.last, g.ebb.phase, g.ctx.entities.ground])).toEqual([1, null, null]);
	await game(page, (g) => {
		g.do('enterRoom', 'willow-gate');
		g.do('clearEnemies');
	});
	await page.waitForTimeout(500);
	expect(await game(page, (g) => g.ebb.armed)).toBeNull();
});

test('it waits for an heir on their way out to stop, and until two rooms after the cape came home', async ({ page }) => {
	test.slow();
	await page.setViewportSize({ width: 320, height: 180 });
	await bootGame(page, 'ebb-waits', 'room=willow-gate');
	const visit = () =>
		game(page, (g) => {
			g.ctx.time.speed = 0;
			g.do('enterRoom', 'willow-gate', 'west');
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
		}).then(() => page.waitForFunction(() => (window.__game as Hook).ebb.armed === 'willow-gate'));
	/** Three seconds, pushing this way. */
	const phase = (x: number) =>
		page.evaluate((x) => {
			const g = window.__game as Hook;
			for (let i = 0; i < 12; i++) {
				// Back again and again, so the door never comes.
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
				g.move(x, 0);
				g.step(15);
			}
			g.move(0, 0);
			return g.ebb.phase;
		}, x);
	await game(page, (g) => g.do('enterRoom', 'stepping-stones'));
	await visit();
	await game(page, (g) => g.emit('relic:recovered', { relicId: 'a', roomId: 'willow-gate', coins: 5, fromGeneration: 1 }));
	expect(await phase(0)).toBeNull();
	await game(page, (g) => g.do('enterRoom', 'stepping-stones'));
	await visit();
	expect(await phase(1)).toBeNull();
	expect(await phase(0)).not.toBeNull();
});

test('the bed can be walked, the chest pays, and the bank is safe', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-loot');
	expect(await playTo(page, 'open')).toBe('open');
	const got = await page.evaluate(() => {
		const g = window.__game as Hook;
		const { player } = g.ctx.entities;
		// Out over what was deep water, and to the chest.
		player.teleport({ x: 3.2, y: 0, z: -4.9 });
		g.step(30);
		const stood = { x: player.position.x, z: player.position.z, falls: g.world.falls };
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
		const opened = g.ebb.opened;
		g.step(12);
		player.teleport({ x: 0.5, y: 0, z: -2.4 });
		for (let i = 0; i < 60 * 12 && g.ebb.phase; i++) g.step(1);
		return { stood, opened, hearts: g.hearts.hearts, pouch: g.pouch, phase: g.ebb.phase, ground: g.ctx.entities.ground };
	});
	expect(got.stood).toEqual({ x: expect.closeTo(3.2, 1), z: expect.closeTo(-4.9, 1), falls: 0 });
	expect(got).toMatchObject({ opened: true, hearts: 3, phase: null, ground: null });
	expect(got.pouch).toBeGreaterThan(0);
	// The river is deep again.
	await put(page, 3, -5.25);
	await page.waitForFunction(() => (window.__game as Hook).world.falls === 1);
});

for (const [hearts, left] of [
	[3, 2],
	[1, 0.5],
	[0.5, 0.5],
] as const) {
	test(`the wave costs one heart at most, and never the last: ${hearts}`, async ({ page }) => {
		test.slow();
		await boot(page, `ebb-caught-${hearts}`);
		await playTo(page, 'wave');
		const got = await page.evaluate((hearts) => {
			const g = window.__game as Hook;
			const { player } = g.ctx.entities;
			if (hearts < 3) g.do('damagePlayer', 3 - hearts);
			g.step(1);
			player.teleport({ x: 2, y: 0, z: -6 });
			let carried = false;
			for (let i = 0; i < 60 * 12 && g.ebb.phase; i++) {
				g.step(1);
				carried ||= g.ebb.carried;
			}
			return { carried, hearts: g.hearts.hearts, controllable: player.controllable, z: player.position.z };
		}, hearts);
		expect(got).toMatchObject({ carried: true, hearts: left, controllable: true });
		expect(got.z).toBeGreaterThan(-3.5);
	});
}

test('the chase: nothing else to use, gold ahead of the crest, and a close escape marked once out', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-chase');
	await playTo(page, 'open');
	const got = await page.evaluate(() => {
		const g = window.__game as Hook;
		const { player, interactables } = g.ctx.entities as never as { player: { teleport(p: object): void }; interactables: { add(i: object): () => void } };
		player.teleport({ x: 3.2, y: 0, z: -4.9 });
		g.step(5);
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
		let used = 0;
		interactables.add({ id: 'spec:lure', roomId: 'willow-gate', radius: 3, prompt: 'prompt.open', position: () => ({ x: 0, y: 0, z: -4 }), enabled: () => true, interact: () => used++ });
		const drops: number[] = [];
		g.ctx.bus.on('loot:dropped', ((d: { sourceId: string; position: { x: number } }) => void (d.sourceId === 'ebb:wave' && drops.push(d.position.x - g.ebb.head!))) as never);
		while (g.ebb.phase !== 'wave') g.step(1);
		player.teleport({ x: 0, y: 0, z: -4 });
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
		while (g.ebb.head! > -2) g.step(1);
		const before = g.ebb.close;
		player.teleport({ x: 0, y: 0, z: -2.9 });
		for (let i = 0; i < 40 && !g.ebb.close; i++) g.step(1);
		const close = g.ebb.close;
		while (g.ebb.phase === 'wave') g.step(1);
		return { used, flung: drops.length, before, close, hurt: g.ebb.hurt, hearts: g.hearts.hearts };
	});
	expect(got).toEqual({ used: 0, flung: expect.any(Number), before: false, close: true, hurt: false, hearts: 3 });
	expect(got.flung).toBeGreaterThanOrEqual(3);
});

test('the bed, the fish and the wave are drawn in the painted light', async ({ page }) => {
	test.slow();
	const errors: string[] = [];
	page.on('console', (m) => {
		// The driver's remarks on speed, about the pictures this test reads back, come only where the browser draws in software.
		if (/GL Driver Message \([^)]*Performance/.test(m.text())) return;
		if (/WebGL|GL_INVALID|shader/i.test(m.text()) && ['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 300));
	});
	// CI has no GPU, where the game would keep the plain light.
	await boot(page, 'ebb-light', '&air=1', true);
	const shares = async (names: string[]) =>
		page.evaluate((names) => {
			const { ctx } = window.__game as Hook;
			const renderer = ctx.renderer as never as { render(s: unknown, c: unknown): void; setRenderTarget(t: null): void; getContext(): WebGL2RenderingContext };
			const camera = (ctx as never as { camera: unknown }).camera;
			const gl = renderer.getContext();
			const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
			const draw = () => {
				renderer.setRenderTarget(null);
				renderer.render(ctx.scene, camera);
				const px = new Uint8Array(w * h * 4);
				gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
				return px;
			};
			// The share of the picture that changes when it isn't drawn.
			return names.map((name) => {
				const { material } = ctx.scene.getObjectByName(name) as { material: { visible: boolean } };
				const [on, off] = [true, false].map((visible) => ((material.visible = visible), draw()));
				material.visible = true;
				let n = 0;
				for (let i = 0; i < on!.length; i += 4) if (Math.abs(on![i]! - off![i]!) + Math.abs(on![i + 1]! - off![i + 1]!) + Math.abs(on![i + 2]! - off![i + 2]!) > 24) n++;
				return n / (w * h);
			});
		}, names);
	const frames = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	await playTo(page, 'open');
	await frames();
	const [bed, fish] = await shares(['ebb:bed', 'ebb:fish']);
	await playTo(page, 'wave');
	await game(page, (g) => {
		while (g.ebb.head! > 2) g.step(1);
	});
	await frames();
	const [wave] = await shares(['ebb:wave']);
	expect(errors).toEqual([]);
	expect(bed).toBeGreaterThan(0.05);
	expect(fish).toBeGreaterThan(0.0005);
	expect(wave).toBeGreaterThan(0.08);
});

/** Which doors are shut, and whether planks hang across the west one. */
const doors = (page: Page) => game(page, (g) => ({ shut: g.world.doors.filter((d) => d.blocked).map((d) => d.id), planks: !!g.ctx.scene.getObjectByName('door-slam:west') }));

test('the doors slam as the river is heard, and an heir at one walks out only after the wave, once they push on', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-door');
	// The ferry is barred for a reason of its own.
	const before = await doors(page);
	expect(before.shut).not.toContain('west');
	await playTo(page, 'open');
	expect(await doors(page)).toEqual(before);
	await playTo(page, 'roar');
	const slammed = await doors(page);
	expect(slammed.planks).toBe(true);
	expect(slammed.shut).toEqual(expect.arrayContaining(['west', 'east', 'south']));
	const got = await page.evaluate(() => {
		const g = window.__game as Hook;
		const { player } = g.ctx.entities;
		const lines: string[] = [];
		g.ctx.bus.on('bark:show', ((b: { text: string }) => void lines.push(b.text)) as never);
		player.teleport({ x: -8.3, y: 0, z: -6 });
		g.press('moveDown', true);
		g.step(60 * 1.5);
		g.press('moveDown', false);
		const ran = [g.currentRoom, g.ebb.phase];
		player.teleport({ x: -9, y: 0, z: 0 });
		g.press('moveLeft', true);
		g.step(20);
		g.press('dash', true);
		g.step(20);
		g.press('dash', false);
		g.press('moveLeft', false);
		const pushed = [g.currentRoom, lines.filter((l) => l === 'Not now. The river is coming.').length];
		while ((g.ebb.phase as string) === 'wave') g.step(1);
		g.step(10);
		const after = [g.currentRoom, g.ebb.phase, g.world.doors.find((d) => d.id === 'west')!.blocked];
		g.press('moveLeft', true);
		g.step(30);
		g.press('moveLeft', false);
		return { ran, pushed, after, left: g.currentRoom };
	});
	expect(got).toEqual({ ran: ['willow-gate', 'wave'], pushed: ['willow-gate', 1], after: ['willow-gate', 'settle', false], left: 'reed-shallows' });
});

for (const phase of ['roar', 'wave'])
	test(`the doors open again whatever cuts it short: ${phase}`, async ({ page }) => {
		test.slow();
		await boot(page, `ebb-doors-${phase}`);
		const before = (await doors(page)).shut;
		const again = async () => {
			await game(page, (g) => {
				g.do('healPlayer', 9);
				g.do('enterRoom', 'stepping-stones');
				g.do('enterRoom', 'willow-gate', 'east');
				g.do('clearEnemies');
				g.do('armEbb');
				g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
			});
			await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
			expect((await doors(page)).shut).toEqual(before);
		};
		const shut = async () => {
			await playTo(page, phase);
			expect((await doors(page)).shut).toContain('west');
		};
		const playOut = () =>
			game(page, (g) => {
				for (let i = 0; i < 60 * 12 && g.ebb.phase; i++) g.step(1);
				return g.ebb.phase;
			});

		// A pause holds them shut, and it goes on from there.
		await shut();
		await game(page, (g) => g.press('pause', true));
		await page.waitForTimeout(300);
		await game(page, (g) => g.press('pause', false));
		expect((await doors(page)).shut).toContain('west');
		await game(page, (g) => g.press('pause', true));
		await page.waitForTimeout(200);
		await game(page, (g) => g.press('pause', false));
		expect(await playOut()).toBeNull();
		expect((await doors(page)).shut).toEqual(before);

		// A shot in the middle of it, skipped.
		await again();
		await shut();
		await game(page, (g) => {
			g.emit('cinematic:request', { id: 'ebb-test', focus: { x: 0, y: 0, z: 0 }, distance: 12, pushMs: 600, holdMs: 4000, skipAfterMs: 0 });
			g.step(30);
			g.press('attack', true);
			g.step(2);
			g.press('attack', false);
		});
		expect(await playOut()).toBeNull();
		expect((await doors(page)).shut).toEqual(before);

		// Reduced motion: no planks topple, they are gone.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await again();
		await shut();
		expect(await playOut()).toBeNull();
		expect(await doors(page)).toEqual({ shut: before, planks: false });
		await page.emulateMedia({ reducedMotion: 'no-preference' });

		// A reload.
		await again();
		await shut();
		await page.goto(`/?seed=1&skipIntro=1&kingdom=ebb-doors-${phase}&room=willow-gate`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		expect(await doors(page)).toEqual({ shut: before, planks: false });

		// A death.
		await again();
		await shut();
		// The game runs on between two calls, by a second or more on a slow machine: how far it had come is read with the blow.
		const at = await game(page, (g) => {
			const { phase } = g.ebb;
			g.do('damagePlayer', 99);
			g.step(2);
			return phase;
		});
		expect(['roar', 'wave']).toContain(at);
		expect(await game(page, (g) => [g.ebb.phase, g.ctx.entities.ground && 'bare', (g as never as { ctx: { entities: { hurried: boolean } } }).ctx.entities.hurried])).toEqual([at, 'bare', false]);
		expect((await doors(page)).shut).toEqual(before);
		// The death scene has the picture to itself: close over them, not the wave's view.
		await page.waitForFunction(() => (window.__game as never as { camera: { position: { y: number } } }).camera.position.y < 6);
	});

test('the river keeps its own gold on the bed when the heir leaves before the wave has gone by, and nothing else', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-gold');
	/** Five of the river's coins on the bed and five on the bank, out of reach, then away. What that adds to the pouch. */
	const leave = () =>
		game(page, (g) => {
			g.ctx.entities.player.teleport({ x: 8, y: 0, z: 4 });
			g.emit('loot:strew', { sourceId: 'ebb:wave', settle: 0, piles: [-3, -2, -1, 0, 1].flatMap((x) => [{ position: { x, y: 0, z: -5.5 }, value: 1 }, { position: { x, y: 0, z: 0 }, value: 1 }]) });
			g.step(30);
			const had = g.pouch;
			g.do('enterRoom', 'stepping-stones');
			return g.pouch - had;
		});
	const back = async () => {
		await game(page, (g) => {
			g.do('enterRoom', 'willow-gate', 'east');
			g.do('clearEnemies');
			g.do('armEbb');
			g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
		});
		await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	};
	// Well away from the river's own coins: one on its way to the heir is theirs.
	await put(page, 8, 4);
	await playTo(page, 'open');
	expect(await leave()).toBe(5);
	await back();
	await put(page, 8, 4);
	await playTo(page, 'wave');
	expect(await leave()).toBe(5);
	// Once it has gone by, and in any other room, everything comes along.
	await back();
	await playTo(page, 'settle');
	expect(await game(page, (g) => {
		g.ctx.entities.player.teleport({ x: 8, y: 0, z: 4 });
		g.emit('loot:strew', { sourceId: 'test', settle: 0, piles: [-3, -2, -1, 0, 1].map((x) => ({ position: { x, y: 0, z: 0 }, value: 1 })) });
		g.step(30);
		const had = g.pouch;
		g.do('enterRoom', 'stepping-stones');
		return g.pouch - had;
	})).toBeGreaterThanOrEqual(5);
});

test('leaving, dying and pausing in the middle of it all leave a river that runs', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-cut-short');
	await playTo(page, 'open');
	const paused = await page.evaluate(async () => {
		const g = window.__game as Hook;
		g.press('pause', true);
		await new Promise((r) => setTimeout(r, 300));
		g.press('pause', false);
		const was = g.ebb.t;
		await new Promise((r) => setTimeout(r, 400));
		const now = g.ebb.t;
		g.press('pause', true);
		await new Promise((r) => setTimeout(r, 200));
		g.press('pause', false);
		return now - was;
	});
	expect(paused).toBe(0);
	const left = await game(page, (g) => {
		g.do('enterRoom', 'stepping-stones');
		g.step(5);
		return { phase: g.ebb.phase, ground: g.ctx.entities.ground, stage: g.ctx.scene.getObjectByName('ebb') ?? null };
	});
	expect(left).toEqual({ phase: null, ground: null, stage: null });

	await game(page, (g) => {
		g.do('enterRoom', 'willow-gate', 'east');
		g.do('clearEnemies');
	});
	// What it left lies there for the rest of this life.
	await page.waitForFunction(() => (window.__game as Hook).ctx.scene.getObjectByName('ebb:leavings'));
	await game(page, (g) => g.do('armEbb'));
	await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	await playTo(page, 'open');
	// The bed stays bare under whoever falls in it; the river runs again in the next life.
	const died = await game(page, (g) => {
		g.do('damagePlayer', 99);
		g.step(2);
		return { phase: g.ebb.phase, bare: g.ctx.entities.ground !== null };
	});
	expect(died).toEqual({ phase: 'open', bare: true });
	await nextHeir(page);
	expect(await game(page, (g) => ({ phase: g.ebb.phase, ground: g.ctx.entities.ground }))).toEqual({ phase: null, ground: null });
});

/** Watch the fall through, and set out as whoever is next. */
async function nextHeir(page: Page): Promise<void> {
	await game(page, (g) => {
		const { generation } = g;
		for (let i = 0; i < 1200 && g.generation === generation; i++) g.step(1);
		g.step(2);
		g.do('continueRun');
		g.step(2);
	});
	await page.waitForFunction(() => (window.__game as Hook).ctx.entities.player.controllable);
}

test('an heir who falls on the bed lies on it dry, and the next one can reach what they carried', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-fall');
	type Fallen = { player: { lift?: number }; };
	const fall = () =>
		game(page, (g) => {
			let lies: { x: number; z: number } | null = null;
			g.ctx.bus.on('relic:dropped', ((e: { position: { x: number; z: number } }) => (lies = e.position)) as never);
			// In one call with the blow, so the wave can't reach them in between.
			for (let i = 0; i < 60 * 30 && g.ebb.phase !== 'wave'; i++) g.step(1);
			(g as never as { ctx: { run: { pouch: number } } }).ctx.run.pouch = 7;
			g.do('damagePlayer', 99);
			g.step(1);
			const at = g.ebb.t;
			// Longer than the fall is watched for.
			g.step(20);
			const p = g.ctx.entities.player;
			const e = g.ctx.entities as never as Fallen;
			const beam = g.ctx.scene.getObjectByName('loot:relic:beam') as { visible: boolean } | undefined;
			return { beam: beam?.visible, phase: g.ebb.phase, stood: g.ebb.t === at, bare: g.ctx.entities.ground !== null, lift: e.player.lift ?? 0, x: p.position.x, z: p.position.z, able: p.controllable, lies: lies as { x: number; z: number } | null };
		});

	// Ahead of the wave: the event stands still, and they lie down on the mud.
	await playTo(page, 'open');
	await put(page, -1, -5.3);
	const ahead = await fall();
	expect(ahead).toMatchObject({ beam: false, phase: 'wave', stood: true, bare: true, able: false });
	expect(ahead.z).toBeCloseTo(-5.3, 1);
	expect(ahead.lift).toBeLessThan(-0.2);
	// The bed is the river's again by then, so what they carried waits on the bank.
	expect(ahead.lies!.z).toBeGreaterThan(-3);
	await nextHeir(page);
	const got = await game(page, (g) => {
		g.do('enterRoom', 'willow-gate', 'east');
		g.do('clearEnemies');
		const relic = (g as never as { ctx: { kingdom: { get(): { relics: { coins: number; position: { x: number; z: number } }[] } } } }).ctx.kingdom.get().relics[0]!;
		const had = g.pouch;
		const beam = (g.ctx.scene.getObjectByName('loot:relic:beam') as { visible: boolean }).visible;
		g.ctx.entities.player.teleport({ x: relic.position.x, y: 0, z: relic.position.z + 1 });
		// The pouch bursts open, and the coins come to them.
		g.step(240);
		return { beam, falls: g.world.falls, more: g.pouch - had, coins: relic.coins };
	});
	// Its light is for whoever comes looking, not for the fall.
	expect(got.beam).toBe(true);
	expect(got.falls).toBe(0);
	expect(got.coins).toBeGreaterThanOrEqual(7);
	expect(got.more).toBeGreaterThanOrEqual(got.coins);
});

test('a pouch left on the bed by a reload waits on the bank', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-reload-pouch');
	await playTo(page, 'open');
	await put(page, -1, -5.3);
	await game(page, (g) => {
		(g as never as { ctx: { run: { pouch: number } } }).ctx.run.pouch = 7;
		g.step(2);
	});
	await page.goto('/?seed=1&skipIntro=1&kingdom=ebb-reload-pouch&room=willow-gate');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const [relic] = await game(page, (g) => (g as never as { ctx: { kingdom: { get(): { relics: { roomId: string; position: { z: number } }[] } } } }).ctx.kingdom.get().relics);
	expect(relic!.roomId).toBe('willow-gate');
	expect(relic!.position.z).toBeGreaterThan(-3);
});

test('an heir who falls in the wave is laid on the bank', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-fall-carried');
	await playTo(page, 'open');
	await put(page, 0, -5.3);
	const laid = await game(page, (g) => {
		for (let i = 0; i < 60 * 30 && !g.ebb.carried; i++) g.step(1);
		g.step(4);
		g.do('damagePlayer', 99);
		g.step(20);
		const p = g.ctx.entities.player as never as { position: { x: number; z: number }; lift: number; controllable: boolean; object: { rotation: { z: number } } };
		return { carried: g.ebb.carried, z: p.position.z, lift: p.lift, roll: p.object.rotation.z, able: p.controllable };
	});
	expect(laid).toMatchObject({ carried: false, lift: 0, roll: 0, able: false });
	expect(laid.z).toBeGreaterThan(-3);
});

test('nothing in it is the first to need a shader, and it asks for no shaking under reduced motion', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-shaders');
	/** Play it through with the heir caught, drawing every frame, and list what was built on the way. */
	const play = () =>
		page.evaluate(async () => {
			const g = window.__game as Hook;
			const { renderer, entities } = g.ctx;
			const frame = () => new Promise((r) => requestAnimationFrame(r));
			let shakes = 0;
			g.ctx.bus.on('fx:shake', () => shakes++);
			const known = new Set(renderer.info.programs.map((p) => p.cacheKey));
			const built: string[] = [];
			const drew = new Set<string>();
			const { geometries } = renderer.info.memory;
			g.do('startEbb');
			for (let i = 0; i < 3000 && g.ebb.phase; i++) {
				g.step(3);
				if (g.ebb.phase === 'open' && !g.ebb.opened) {
					entities.player.teleport({ x: 3.4, y: 0, z: -5.2 });
					g.press('interact', true);
					g.step(2);
					g.press('interact', false);
				}
				await frame();
				if (g.ebb.phase) drew.add(g.ebb.phase);
				for (const p of renderer.info.programs) {
					if (known.has(p.cacheKey)) continue;
					known.add(p.cacheKey);
					built.push(`${g.ebb.phase}: ${p.cacheKey.slice(0, 80)}`);
				}
			}
			return { built, drew: [...drew], hurt: g.hearts.hearts < 3, shakes, grew: renderer.info.memory.geometries - geometries };
		});
	const full = await play();
	expect(full.built).toEqual([]);
	expect(full).toMatchObject({ drew: ['hush', 'draw', 'open', 'roar', 'wave', 'settle'], hurt: true });
	expect(full.shakes).toBeGreaterThan(3);

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await game(page, (g) => {
		g.do('healPlayer', 9);
		g.do('enterRoom', 'willow-gate', 'east');
		g.do('clearEnemies');
		g.do('armEbb');
	});
	await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	const drops = await page.evaluate(async () => {
		const g = window.__game as Hook;
		let most = 0;
		let shakes = 0;
		g.ctx.bus.on('fx:shake', () => shakes++);
		g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
		g.do('startEbb');
		for (let i = 0; i < 3000 && g.ebb.phase; i++) {
			g.step(3);
			await new Promise((r) => requestAnimationFrame(r));
			most = Math.max(most, g.ebb.stage?.drops ?? 0);
		}
		return { most, shakes, done: g.ebb.phase };
	});
	expect(drops).toEqual({ most: 0, shakes: 0, done: null });
});

test('an heir caught at either end of the bed lands on the bank, even once the wave has gone by', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-ends');
	const again = async () => {
		await game(page, (g) => {
			g.do('healPlayer', 9);
			g.do('enterRoom', 'stepping-stones');
			g.do('enterRoom', 'willow-gate', 'east');
			g.do('clearEnemies');
			g.do('armEbb');
			g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
		});
		await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	};
	/** Stand there until the wave comes, and die `dies` steps after it has gone by. */
	const stand = (x: number, z: number, dies = -1) =>
		page.evaluate(
			([x, z, dies]) => {
				const g = window.__game as Hook;
				const { player } = g.ctx.entities;
				g.do('startEbb');
				for (let i = 0; i < 60 * 30 && g.ebb.phase !== 'wave'; i++) g.step(1);
				for (let i = 0; i < 600 && !g.ebb.carried && g.ebb.phase === 'wave'; i++) {
					player.teleport({ x, y: 0, z });
					g.step(1);
				}
				const caught = g.ebb.carried;
				for (let i = 0; i < 600 && g.ebb.carried && g.ebb.phase === 'wave'; i++) g.step(1);
				const late = g.ebb.carried;
				if (dies >= 0) {
					g.step(dies);
					g.do('damagePlayer', 99);
				}
				// Less than the river takes to settle, or than a fall is watched for.
				g.step(dies >= 0 ? 10 : 50);
				return { caught, late, carried: g.ebb.carried, hearts: g.hearts.hearts, able: player.controllable, bank: player.position.z > -3.5 };
			},
			[x, z, dies] as const,
		);
	for (const [x, z, late] of [
		[-9.6, -4.4, true],
		[-8.8, -3.75, true],
		[-8, -3.75, true],
		[-9.6, -7, false],
		[9, -3.8, false],
		[9, -7, false],
	] as const) {
		expect(await stand(x, z), `standing at ${x}, ${z}`).toEqual({ caught: true, late, carried: false, hearts: 2, able: true, bank: true });
		await again();
	}
	expect(await stand(-8.8, -3.75, 2)).toMatchObject({ late: true, carried: false, able: false, bank: true });
});

test('it keeps a quality step chosen before it, lays the fish still under reduced motion, and puts the chest away', async ({ page }) => {
	test.slow();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 320, height: 180 });
	await bootGame(page, 'ebb-stage', 'room=willow-gate&quality=3');
	await game(page, (g) => {
		g.emit('quality:changed', { level: 3, pixelRatio: 1, shadows: false, frameMs: null });
		g.do('clearEnemies');
		g.do('armEbb');
		g.ctx.entities.player.teleport({ x: 0.5, y: 0, z: -2.2 });
	});
	await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	await playTo(page, 'open');
	const got = await page.evaluate(async () => {
		const g = window.__game as Hook;
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		type Mesh = { count: number; geometry: { attributes: Record<string, { array: ArrayLike<number> }>; addEventListener(type: string, f: () => void): void } | undefined; traverse(f: (o: Mesh) => void): void };
		const fish = g.ctx.scene.getObjectByName('ebb:fish') as Mesh;
		const beats = Array.from(fish.geometry!.attributes.flop!.array).slice(0, fish.count).filter((v) => v !== 0).length;
		let had = 0;
		let gone = 0;
		(g.ctx.scene.getObjectByName('ebb:chest') as Mesh).traverse((o) => {
			if (!o.geometry) return;
			had++;
			o.geometry.addEventListener('dispose', () => gone++);
		});
		const count = fish.count;
		g.do('enterRoom', 'stepping-stones');
		return { count, beats, had: had > 0, left: had - gone };
	});
	expect(got).toEqual({ count: 6, beats: 0, had: true, left: 0 });
});

test('nobody hits their stride once the river has gone quiet, so the wave is as fast against them as it was made', async ({ page }) => {
	test.slow();
	await boot(page, 'ebb-stride');
	// A later heir, in a room the family knows.
	await game(page, (g) => {
		g.do('enterRoom', 'stepping-stones');
		g.do('clearEnemies');
		g.do('damagePlayer', 99);
	});
	await nextHeir(page);
	await game(page, (g) => {
		(g as never as { ctx: { kingdom: { room(id: string): { changedInGeneration: number } } } }).ctx.kingdom.room('willow-gate').changedInGeneration = 0;
		g.do('enterRoom', 'willow-gate', 'east');
		g.do('clearEnemies');
		g.do('armEbb');
		g.ctx.entities.player.teleport({ x: 7, y: 0, z: 4 });
	});
	await page.waitForFunction(() => (window.__game as Hook).ebb.armed !== null && (window.__game as Hook).ebb.stage?.warm);
	const top = await game(page, (g) => {
		const p = g.ctx.entities.player as never as { teleport(p: object): void; velocity: { x: number; z: number } };
		/** The fastest they run west along the lawn, over and over, for as long as `on`. */
		const run = (z: number, on: (i: number) => boolean) => {
			let most = 0;
			for (let i = 0; i < 900 && on(i); i++) {
				if (i % 100 === 0) p.teleport({ x: 7, y: 0, z });
				g.press('moveLeft', true);
				g.step(1);
				most = Math.max(most, Math.hypot(p.velocity.x, p.velocity.z));
			}
			g.press('moveLeft', false);
			return Math.round(most * 10) / 10;
		};
		const before = run(4, (i) => i < 300);
		g.do('startEbb');
		return { before, during: ['hush', 'draw', 'open', 'roar', 'wave'].map((phase) => run(1, () => g.ebb.phase === phase)) };
	});
	expect(top.before).toBeGreaterThan(8);
	expect(top.during).toEqual([7, 7, 7, 7, 7]);
});
