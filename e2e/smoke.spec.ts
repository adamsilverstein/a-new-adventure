import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

test('boots into the village and exposes window.__game', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'smoke');

	const state = await page.evaluate(() => {
		const g = window.__game!;
		return { room: g.currentRoom, generation: g.generation, player: g.playerPosition, pouch: g.pouch, settings: g.settings, events: g.events };
	});
	expect(state.room).toBe('village');
	expect(state.generation).toBe(1);
	expect(state.player).not.toBeNull();
	expect(state.pouch).toBe(0);
	expect(state.settings.gameSpeed).toBe(1);
	expect(state.events).toContain('run:started');
	expect(errors).toEqual([]);
});

test('smashing a pot fills the pouch', async ({ page }) => {
	await bootGame(page, 'smash');
	// Stand left of pot-1 (3, 0), face east, attack.
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => (window.__game?.pouch ?? 0) > 0);
	expect(await page.evaluate(() => window.__game!.events)).toContain('breakable:smashed');
});

test('dying hands over to the next generation', async ({ page }) => {
	await bootGame(page, 'death');
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	// Run 2 starts when the player picks "Continue as <heir>"; the M1 loop test checks the prompt holds it.
	await continueAsNextHeir(page);
	const events = await page.evaluate(() => window.__game!.events);
	expect(events).toContain('player:died');
	expect(events.lastIndexOf('run:started')).toBeGreaterThan(events.indexOf('player:died'));
});

/**
 * The M1 definition of done (planning/game-design/13-prototype-brief.md) with
 * every system merged: one kingdom played through a run, a death and the next
 * heir's run, checking the seams between systems rather than each one alone.
 */

interface Relic {
	id: string;
	roomId: string;
	position: { x: number; z: number };
	coins: number;
	generation: number;
}

/** Run a snippet against the live game. `g` is window.__game with ctx loosely typed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const teleport = (page: Page, x: number, z: number, face?: { x: number; z: number }) =>
	page.evaluate(
		({ x, z, face }) => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const p = (window.__game as any).ctx.entities.player;
			p.teleport({ x, y: 0, z });
			if (face) p.facing.set(face.x, 0, face.z);
		},
		{ x, z, face },
	);
/** Let the real loop render `n` frames, so frame() code (camera, cutaway, tells) runs. */
const frames = (page: Page, n: number) =>
	page.evaluate((n) => new Promise<void>((done) => {
		const tick = (left: number) => (left <= 0 ? done() : requestAnimationFrame(() => tick(left - 1)));
		tick(n);
	}), n);

async function openInheritedChest(page: Page): Promise<void> {
	const before = await page.evaluate(() => window.__game!.events.filter((e) => e === 'note:shown').length);
	await inGame(page, (g) => {
		const chest = g.ctx.entities.interactables.all().find((i: { id: string }) => i.id.endsWith('inherited-chest'));
		const { x, z } = chest.position();
		g.ctx.entities.player.teleport({ x: x + 0.8, y: 0, z });
	});
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	await page.waitForFunction((n) => window.__game!.events.filter((e) => e === 'note:shown').length > n, before);
}

/**
 * Start run 2. generation/ holds it until run:continue. With `viaPrompt`,
 * press hud/'s "Continue as <heir>" button the way a player would (the game
 * must be booted without skipIntro). Otherwise skipIntro has hud/ continue
 * by itself, and `continueRun` covers a build without hud/.
 */
async function continueAsNextHeir(page: Page, viaPrompt = false): Promise<void> {
	const started = () => window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died');
	if (viaPrompt) {
		const prompt = page.locator('#hud-continue');
		// Timed in the page, from the death to the first frame the prompt is on screen, so slow test round-trips don't count.
		const offeredMs = await page
			.waitForFunction(
				() => {
					const el = document.getElementById('hud-continue');
					const died = (window as unknown as { diedAt?: number }).diedAt;
					return el && !el.hidden && el.offsetParent !== null && died !== undefined ? performance.now() - died : false;
				},
				undefined,
				{ timeout: 10_000 },
			)
			.then((h) => h.jsonValue() as Promise<number>);
		expect(offeredMs).toBeLessThan(10_000);
		await expect(prompt).toContainText(await page.evaluate(() => window.__game!.heir));
		// Nothing starts until the player chooses to.
		expect(await page.evaluate(started)).toBe(false);
		await page.keyboard.press('KeyE');
	} else {
		await page.waitForFunction(
			() =>
				(window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue === 2 ||
				(window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died')),
			undefined,
			{ timeout: 10_000 },
		);
		if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue === 2)) {
			await page.evaluate(() => window.__game!.do('continueRun'));
		}
	}
	await page.waitForFunction(started);
}

/** Every inheritance note on screen: generation/'s stopgap overlay and hud/'s note, whichever exist. */
const visibleNotes = (page: Page) => page.locator('#inherited-note, .hud-note').filter({ visible: true });

test('M1 loop: smash, die, and the next heir finds a changed kingdom', async ({ page }) => {
	// About 15 s locally; a shared CI runner rendering with SwiftShader needs several times that.
	test.setTimeout(150_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	// No skipIntro: the generation card and the Continue prompt run as a player sees them.
	await page.goto('/?seed=1&fresh=1&kingdom=m1-loop');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'), undefined, { timeout: 10_000 });
	expect(await page.evaluate(() => window.__game!.events)).toContain('run:started');
	expect(await page.evaluate(() => window.__game!.generation)).toBe(1);

	// The founder's chest grants the gauntlets, which player/ applies at once.
	await openInheritedChest(page);
	expect(await page.evaluate(() => window.__game!.events)).toContain('item:granted');
	expect(await inGame(page, (g) => g.player.heavy)).toBe(true);
	await expect(visibleNotes(page)).toHaveCount(1);

	// Smash a real village pot with a real key press: coins spray and the magnet fills the pouch.
	const pot = await inGame(page, (g) => g.ctx.entities.damageables.all().find((d: { id: string }) => d.id.endsWith('pot-1')).position());
	await teleport(page, pot.x - 1, pot.z, { x: 1, z: 0 });
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => window.__game!.events.includes('breakable:smashed'));
	await page.waitForFunction(() => (window.__game?.pouch ?? 0) > 0);

	// The neighbour's house (west face at x=5) stops the heir.
	await teleport(page, 3.5, -7);
	const blocked = await inGame(page, (g) => {
		g.move(1, 0);
		g.step(90);
		g.move(0, 0);
		return g.playerPosition;
	});
	expect(blocked.x).toBeLessThan(5 - 0.3);
	expect(blocked.x).toBeGreaterThan(4);

	// Onboarding beat 3: walking into the gap drops the heir back, a dash crosses it.
	await page.evaluate(() => window.__game!.do('enterRoom', 'dash-gap', 'west'));
	await teleport(page, -2, 0);
	await page.evaluate(() => window.__game!.step(1));
	await teleport(page, 0, 0);
	await page.evaluate(() => window.__game!.step(1));
	expect(await inGame(page, (g) => g.world.falls)).toBe(1);
	await teleport(page, -1.3, 0, { x: 1, z: 0 });
	await inGame(page, (g) => {
		g.step(1);
		g.press('dash');
		g.step(1);
		g.press('dash', false);
		g.step(20);
	});
	expect(await inGame(page, (g) => g.world.falls)).toBe(1);
	expect((await page.evaluate(() => window.__game!.playerPosition!)).x).toBeGreaterThan(1);

	// Die in the pot corridor carrying the pouch, clear of the spawn so run 2 doesn't recover the relic on arrival.
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	await teleport(page, -5, 0);
	const carried = await page.evaluate(() => window.__game!.pouch);
	expect(carried).toBeGreaterThan(0);
	await inGame(page, (g) => g.bus.on('player:died', () => ((window as unknown as { diedAt: number }).diedAt = performance.now())));
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	const [relic] = await inGame(page, (g) => g.kingdom.relics as Relic[]);
	expect(relic).toMatchObject({ roomId: 'pot-corridor', coins: carried, generation: 1 });

	// The next heir is offered in under 10 s; run 2 starts when the player continues.
	await continueAsNextHeir(page, true);
	await page.waitForFunction(() => window.__game!.events.filter((e) => e === 'intro:finished').length === 2, undefined, { timeout: 10_000 });
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('village');
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(0);

	// Family items persist: the new heir hits as hard without reopening anything.
	expect(await inGame(page, (g) => g.kingdom.items)).toContain('founders-gauntlets');
	expect(await inGame(page, (g) => g.player.heavy)).toBe(true);

	// 2-3 rooms changed, the death room among them, each with a tell on the village door to it.
	const changed = await inGame(page, (g) =>
		Object.entries(g.kingdom.rooms as Record<string, { stateId: string; changedInGeneration: number }>)
			.filter(([, r]) => r.changedInGeneration === 2 && r.stateId !== 'base')
			.map(([id, r]) => ({ id, stateId: r.stateId })),
	);
	expect(changed.length).toBeGreaterThanOrEqual(2);
	expect(changed.length).toBeLessThanOrEqual(3);
	expect(changed.map((c) => c.id)).toContain('pot-corridor');
	const doors = await inGame(page, (g) => g.world.doors as { to: string; tell: string | null }[]);
	expect(doors.find((d) => d.to === 'pot-corridor')?.tell).toBeTruthy();
	for (const door of doors.filter((d) => changed.some((c) => c.id === d.to))) expect(door.tell).toBeTruthy();

	// The camera's cutaway raycasts past every tell and its caption sprite without throwing.
	const tells = await inGame(page, (g) => {
		const out: { x: number; z: number }[] = [];
		g.ctx.scene.traverse((o: { name: string; getWorldPosition(v: object): { x: number; z: number } }) => {
			if (o.name.startsWith('tell:')) {
				const p = o.getWorldPosition(new g.ctx.camera.position.constructor());
				out.push({ x: p.x, z: p.z });
			}
		});
		return out;
	});
	expect(tells.length).toBeGreaterThan(0);
	for (const t of tells) {
		// The camera sits south (+z) of the heir, so standing north of a tell puts it in the line of sight.
		// Clamped well inside the 30 x 22 square, so it never stands in a doorway and walks out.
		await teleport(page, Math.max(-13, Math.min(13, t.x)), Math.max(-9, Math.min(9, t.z - 1.5)));
		await frames(page, 6);
	}
	expect(await inGame(page, (g) => typeof g.camera.cutaway)).toBe('number');

	// The fallen heir's note, shown once even with hud/ and generation/ both listening.
	await openInheritedChest(page);
	await expect(visibleNotes(page)).toHaveCount(1);
	await expect(visibleNotes(page)).toContainText('I fell in the pot corridor');

	// The death room builds its new state, and the relic waits there.
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	const corridor = changed.find((c) => c.id === 'pot-corridor')!;
	expect(await page.evaluate(() => window.__game!.roomState)).toBe(corridor.stateId);
	expect(corridor.stateId).not.toBe('base');
	await page.waitForFunction((id) => (window.__game as unknown as { loot: { relics: string[] } }).loot.relics.includes(id), relic!.id);
	await teleport(page, relic!.position.x, relic!.position.z);
	await page.waitForFunction(() => window.__game!.events.includes('relic:recovered'));
	await page.waitForFunction((coins) => window.__game?.pouch === coins, carried);
	expect(await inGame(page, (g) => g.kingdom.relics)).toEqual([]);

	expect(errors).toEqual([]);
});

test('M1 persistence: the changed kingdom and family items survive a reload', async ({ page }) => {
	await bootGame(page, 'm1-reload');
	await openInheritedChest(page);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await continueAsNextHeir(page);
	const before = await inGame(page, (g) => ({ rooms: g.kingdom.rooms, items: g.kingdom.items, heir: g.heir }));

	await page.goto('/?seed=1&skipIntro=1&kingdom=m1-reload');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await inGame(page, (g) => ({ rooms: g.kingdom.rooms, items: g.kingdom.items, heir: g.heir, heavy: g.player.heavy }));
	expect(after.heir).toBe(before.heir);
	expect(after.items).toEqual(before.items);
	expect(after.heavy).toBe(true);
	for (const [id, r] of Object.entries(before.rooms as Record<string, { stateId: string }>)) expect(after.rooms[id]?.stateId).toBe(r.stateId);
});

test('M1 seam: a relic dropped where the floor later collapses can still be recovered', async ({ page }) => {
	await bootGame(page, 'm1-relic-gap');
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	await teleport(page, 0, 0);
	await page.evaluate(() => window.__game!.do('dropLoot', 5));
	await page.waitForFunction(() => window.__game?.pouch === 5);
	await teleport(page, 0, 0);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await continueAsNextHeir(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	test.skip((await page.evaluate(() => window.__game!.roomState)) !== 'collapsed', 'The corridor did not collapse for this seed');

	// Walk east into the collapse: the pit sends the heir back, but the relic is in reach of the lip.
	// Holds while the gap's half-width (world/ pot-corridor variant) plus the pit lip margin
	// (world/pits.ts) stays inside RELIC_RECOVER_RADIUS (loot/tuning.ts): 0.75 + 0.4 < 1.3 m.
	await teleport(page, -4, 0);
	await inGame(page, (g) => {
		g.move(1, 0);
		g.step(120);
		g.move(0, 0);
	});
	expect(await page.evaluate(() => window.__game!.events)).toContain('relic:recovered');
});
