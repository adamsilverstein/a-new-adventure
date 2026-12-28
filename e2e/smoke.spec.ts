import type { Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { WAYSTONES } from '../src/systems/world/waystones';
import { bootGame, expect, gotoGame, noPixels, smallWindow, test } from './game';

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
	await bootGame(page, 'smash', 'renderer=none');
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
	await bootGame(page, 'death', 'renderer=none');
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

/** Open the ancestor's chest. Returns the notes on screen as soon as one is: they last five seconds (#634), less than a slow runner may need for its next call. */
async function openInheritedChest(page: Page): Promise<string[]> {
	const before = await page.evaluate(() => window.__game!.events.filter((e) => e === 'note:shown').length);
	await inGame(page, (g) => {
		const chest = g.ctx.entities.interactables.all().find((i: { id: string }) => i.id.endsWith('inherited-chest'));
		const { x, z } = chest.position();
		g.ctx.entities.player.teleport({ x: x + 0.8, y: 0, z });
	});
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	const notes = await page.waitForFunction((n) => {
		if (window.__game!.events.filter((e) => e === 'note:shown').length <= n) return null;
		const up = [...document.querySelectorAll<HTMLElement>('#inherited-note, .hud-note')].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility === 'visible');
		return up.length > 0 && up.map((e) => e.textContent!);
	}, before);
	return (await notes.jsonValue()) as string[];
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
					// Its place is kept under the card, unseen (#667).
					return el?.checkVisibility({ visibilityProperty: true }) && died !== undefined ? performance.now() - died : false;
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

/** Generation 1 opens the founder's chest and fills the pouch from a village pot. */
async function chestAndPot(page: Page): Promise<void> {
	// The founder's chest grants the gauntlets, which player/ applies at once.
	const founder = await openInheritedChest(page);
	expect(await page.evaluate(() => window.__game!.events)).toContain('item:granted');
	expect(await inGame(page, (g) => g.player.heavy)).toBe(true);
	expect(founder).toHaveLength(1);

	// Smash a real village pot with a real key press: coins spray and the magnet fills the pouch.
	const pot = await inGame(page, (g) => g.ctx.entities.damageables.all().find((d: { id: string }) => d.id.endsWith('pot-1')).position());
	await teleport(page, pot.x - 1, pot.z, { x: 1, z: 0 });
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => window.__game!.events.includes('breakable:smashed'));
	await page.waitForFunction(() => (window.__game?.pouch ?? 0) > 0);
}

/** The heir dies in the pot corridor with the pouch. Returns the relic, and how many coins it holds. */
async function dieInCorridor(page: Page): Promise<{ relic: Relic; carried: number }> {
	// Die in the pot corridor carrying the pouch, clear of the spawn so run 2 doesn't recover the relic on arrival.
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	await teleport(page, -5, 0);
	const carried = await page.evaluate(() => window.__game!.pouch);
	expect(carried).toBeGreaterThan(0);
	await inGame(page, (g) => g.bus.on('player:died', () => ((window as unknown as { diedAt: number }).diedAt = performance.now())));
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	const [relic] = await inGame(page, (g) => g.kingdom.relics as Relic[]);
	expect(relic).toMatchObject({ roomId: 'pot-corridor', coins: carried, generation: 1 });
	return { relic: relic!, carried };
}

const watchErrors = (page: Page): string[] => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	return errors;
};

// Two halves, each with a boot of its own: as one test it took up to 126 of its 150 seconds in CI.
test('M1 loop: from the first card to the next heir in the village, as a player sees it', async ({ page }) => {
	const errors = watchErrors(page);
	await smallWindow(page);
	// No skipIntro: the generation card and the Continue prompt run as a player sees them.
	await noPixels(page);
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=m1-loop');
	// Boot plus the card: about 4.7 s headless with #105's piece cache. hud/ caps each frame's share of the
	// card at 0.1 s, so a heavily loaded machine (2-3 fps in software) can still stretch it past this.
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
	expect(await page.evaluate(() => window.__game!.events)).toContain('run:started');
	expect(await page.evaluate(() => window.__game!.generation)).toBe(1);

	await chestAndPot(page);
	await dieInCorridor(page);

	// The next heir is offered in under 10 s; run 2 starts when the player continues.
	await continueAsNextHeir(page, true);
	await page.waitForFunction(() => window.__game!.events.filter((e) => e === 'intro:finished').length === 2, undefined, { timeout: 10_000 });
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('village');
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(0);

	// Family items persist: the new heir hits as hard without reopening anything.
	expect(await inGame(page, (g) => g.kingdom.items)).toContain('founders-gauntlets');
	expect(await inGame(page, (g) => g.player.heavy)).toBe(true);
	expect(errors).toEqual([]);
});

test('M1 loop: smash, dash, die, and the next heir finds a changed kingdom', async ({ page }) => {
	const errors = watchErrors(page);
	await smallWindow(page);
	// The cards have their turn in the test above.
	await noPixels(page);
	await bootGame(page, 'm1-changed');
	await chestAndPot(page);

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

	const { relic, carried } = await dieInCorridor(page);
	await continueAsNextHeir(page);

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
	expect(await openInheritedChest(page)).toEqual([expect.stringContaining('I fell in the pot corridor')]);

	// The death room builds its new state, and the relic waits there.
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	const corridor = changed.find((c) => c.id === 'pot-corridor')!;
	expect(await page.evaluate(() => window.__game!.roomState)).toBe(corridor.stateId);
	expect(corridor.stateId).not.toBe('base');
	await page.waitForFunction((id) => (window.__game as unknown as { loot: { relics: string[] } }).loot.relics.includes(id), relic.id);
	await teleport(page, relic.position.x, relic.position.z);
	await page.waitForFunction(() => window.__game!.events.includes('relic:recovered'));
	await page.waitForFunction((coins) => window.__game?.pouch === coins, carried);
	expect(await inGame(page, (g) => g.kingdom.relics)).toEqual([]);

	expect(errors).toEqual([]);
});

test('M1 persistence: the changed kingdom and family items survive a reload', async ({ page }) => {
	await bootGame(page, 'm1-reload', 'renderer=none');
	await openInheritedChest(page);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await continueAsNextHeir(page);
	const before = await inGame(page, (g) => ({ rooms: g.kingdom.rooms, items: g.kingdom.items, heir: g.heir }));

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=m1-reload&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await inGame(page, (g) => ({ rooms: g.kingdom.rooms, items: g.kingdom.items, heir: g.heir, heavy: g.player.heavy }));
	expect(after.heir).toBe(before.heir);
	expect(after.items).toEqual(before.items);
	expect(after.heavy).toBe(true);
	for (const [id, r] of Object.entries(before.rooms as Record<string, { stateId: string }>)) expect(after.rooms[id]?.stateId).toBe(r.stateId);
});

test('M1 seam: a relic dropped where the floor later collapses can still be recovered', async ({ page }) => {
	await bootGame(page, 'm1-relic-gap', 'renderer=none');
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

/**
 * The M2 definition of done (planning/game-design/14-m2-brief.md): one kingdom across three
 * generations, through the real rooms and props rather than each system's own fixtures. The
 * first spell in generation 1, a changed forest room in generation 2, the grandfather's chest
 * in generation 3, and the guardian spared here and slain in a second kingdom.
 */

/** Press and release an action across two simulated frames. */
async function tap(page: Page, action: string): Promise<void> {
	await page.evaluate((a) => window.__game!.press(a), action);
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate((a) => window.__game!.press(a, false), action);
}

/** Stand beside an interactable in the current room, by id suffix, and use it. */
async function useProp(page: Page, suffix: string, dx: number, dz: number): Promise<void> {
	await inGame(page, (g) => g.do('clearEnemies'));
	const found = await page.evaluate(
		([s, x, z]) => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const g = window.__game as any;
			const it = g.ctx.entities.interactables.all().find((i: { id: string }) => i.id.endsWith(s as string));
			if (!it) return false;
			const at = it.position();
			g.ctx.entities.player.teleport({ x: at.x + (x as number), y: 0, z: at.z + (z as number) });
			return true;
		},
		[suffix, dx, dz] as const,
	);
	expect(found, `interactable ${suffix}`).toBe(true);
	await tap(page, 'interact');
}

/** Hand over to the next heir where the current one stands, and start their run. */
async function handOver(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.waitForFunction((n) => window.__game!.generation === n, generation);
	await page.waitForFunction(
		() => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const g = window.__game as any;
			if (g.awaitingContinue) g.do('continueRun');
			return g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
		},
		undefined,
		{ timeout: 15_000 },
	);
}

const noCinematic = () => !(window.__game as unknown as { cinematic: string | null }).cinematic;

/**
 * Into the glade and swing at the stag through combat/ until it kneels. Its
 * guard turns blows outside an opening to a chip (QA H3), so wait for the
 * recovery after its opening charge (or a daze) and land one big blow then,
 * holding the heir inside the ring so a charge can't shove them out of a door.
 */
async function bringStagLow(page: Page): Promise<void> {
	await page.evaluate(() => window.__game!.do('enterRoom', 'guardian-glade'));
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { form: string } | null }).guardian?.form === 'old-stag');
	await inGame(page, (g) => {
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.ctx.bus.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	expect(await inGame(page, (g) => g.guardian?.state)).toBe('kneel');
}

test('M2 slice: spell in generation 1, a changed forest room in 2, the grandfather\'s chest and a spared guardian in 3', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'm2-slice', 'renderer=none');

	// Generation 1: the ember-hollow chest grants the Ember charm, and Cast fires it.
	await page.evaluate(() => window.__game!.do('enterRoom', 'ember-hollow'));
	await useProp(page, 'ember-hollow:ember-chest', 0, 0.9);
	await page.waitForFunction(() => (window.__game as unknown as { magic: { stacks: Record<string, number> } }).magic.stacks['ember-charm'] === 1);
	const swingsBefore = await inGame(page, (g) => (g.heirVisual?.played ?? []).filter((c: string) => c === 'attack').length);
	await tap(page, 'cast');
	await page.waitForFunction(() => window.__game!.events.includes('spell:cast'));
	// player/ poses the heir for the cast (#104's onCast).
	expect(await inGame(page, (g) => (g.heirVisual?.played ?? []).filter((c: string) => c === 'attack').length)).toBeGreaterThan(swingsBefore);

	// The first heir into old-shrine leaves the blade in the stash chest.
	await page.evaluate(() => window.__game!.do('enterRoom', 'old-shrine'));
	await useProp(page, 'old-shrine:stash-chest', -0.9, 0.9);
	await page.waitForFunction(() => (window.__game as unknown as { kingdom: { stashes: unknown[] } }).kingdom.stashes.length === 1);
	await page.waitForFunction(noCinematic, undefined, { timeout: 20_000 });

	// Die in the hunters' blind.
	await page.evaluate(() => window.__game!.do('enterRoom', 'hunter-blind'));
	await handOver(page, 2);

	// Generation 2: the death room is among the changes, and the door into it from sunken-path shows the tell.
	const changes = await inGame(page, (g) => g.generationChanges[2] ?? g.generationChanges['2']);
	expect(changes.map((c: { roomId: string }) => c.roomId)).toContain('hunter-blind');
	await page.evaluate(() => window.__game!.do('enterRoom', 'sunken-path'));
	const tell = await inGame(page, (g) => g.world.doors.find((d: { to: string }) => d.to === 'hunter-blind')?.tell);
	expect(tell).toBeTruthy();
	await handOver(page, 3);

	// Generation 3: the grandfather's chest opens and grants the ancestor blade.
	await page.evaluate(() => window.__game!.do('enterRoom', 'old-shrine'));
	await useProp(page, 'old-shrine:stash-chest', -0.9, 0.9);
	await page.waitForFunction(() => window.__game!.events.includes('stash:opened'), undefined, { timeout: 20_000 });
	await page.waitForFunction(() => (window.__game as unknown as { magic: { items: string[] } }).magic.items.includes('ancestor-blade'));
	await page.waitForFunction(noCinematic, undefined, { timeout: 20_000 });

	// The Old Stag yields, and walking away spares it.
	await bringStagLow(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'stag-approach'));
	expect(await inGame(page, (g) => g.kingdom.guardians['old-stag'])).toMatchObject({ spared: 1, slain: 0 });
	expect(errors).toEqual([]);
});

test('M2 slice: a second kingdom slays the guardian, and its fawn guards the glade', async ({ page }) => {
	test.setTimeout(120_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'm2-slay', 'renderer=none');
	await bringStagLow(page);
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { hittable: boolean } }).guardian?.hittable === true);
	await inGame(page, (g) => {
		const { x, z } = g.guardian;
		g.ctx.bus.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 1, knockback: 6 });
	});
	expect(await inGame(page, (g) => g.kingdom.guardians['old-stag'])).toMatchObject({ slain: 1 });
	await handOver(page, 2);
	await page.evaluate(() => window.__game!.do('enterRoom', 'guardian-glade'));
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { form: string } | null }).guardian?.form === 'fawn');
	expect(errors).toEqual([]);
});

/**
 * The M3a definition of done (planning/game-design/15-m3-brief.md): the river behind the forest
 * seal, through the real rooms, doors and props. One kingdom breaks the forest seal, takes the
 * waystone, deflects a bolt, pays the troll and breaks the river seal. A second spares the troll:
 * the bridge mends and the gift arrives two generations later. A third slays it: the bridge
 * falls, the old ford opens, and the river seal breaks from there.
 */

/** Press and release an action, stepping past the release so the next poll sees it (#331). */
const press = (page: Page, action: string) =>
	page.evaluate((a) => {
		const g = window.__game!;
		g.press(a);
		g.step(2);
		g.press(a, false);
		g.step(2);
	}, action);

/** Walk out of the current room through one of its doors, from just inside it, as a player does. */
async function walkThrough(page: Page, doorId: string): Promise<void> {
	const from = (await page.evaluate(() => window.__game!.currentRoom))!;
	const room = ROOMS[from]!;
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2;
	const hd = room.size.depth / 2;
	const out = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[door.side] as [number, number];
	const at = out[0] ? { x: out[0] * (hw - 1.5), z: door.offset } : { x: door.offset, z: out[1] * (hd - 1.5) };
	await page.evaluate(
		([at, out, from]) => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const g = window.__game as any;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: at.x, y: 0, z: at.z });
			g.step(2);
			g.move(out[0], out[1]);
			for (let i = 0; i < 180 && g.currentRoom === from; i++) g.step(1);
			g.move(0, 0);
			g.step(1);
		},
		[at, out, from] as const,
	);
	expect(await page.evaluate(() => window.__game!.currentRoom), `through ${from}'s ${doorId} door`).toBe(door.to);
}

/** Step the game by hand until the running cinematic ends. */
const sitThrough = (page: Page) =>
	inGame(page, (g) => {
		for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
		return g.cinematic as string | null;
	});

/** Onto the troll's bridge from bridge-foot, the troll guarding its deck. */
async function meetTroll(page: Page): Promise<void> {
	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge', 'south'));
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } | null }).guardian?.state === 'guard');
}

/**
 * Bring the troll to sit through combat/: crowd it so its slams miss, and land one big
 * blow whenever its club is stuck or it recovers from a throw (as troll-memory.spec.ts).
 */
async function bringTrollLow(page: Page): Promise<void> {
	await inGame(page, (g) => {
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z + 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	expect(await inGame(page, (g) => g.guardian?.state)).toBe('kneel');
}

/** Stand before the seal in the current room and break it. */
async function breakSeal(page: Page, sealId: string): Promise<{ outcome: string }> {
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
		g.step(2);
	});
	expect(await inGame(page, (g) => g.seal)).toMatchObject({ sealId, ready: true, broken: false });
	await press(page, 'interact');
	const broken = await inGame(page, (g) => g.ctx.bus.log.filter((e: { type: string }) => e.type === 'seal:broken').at(-1)?.payload);
	expect(broken).toMatchObject({ sealId });
	expect(await sitThrough(page)).toBeFalsy();
	return broken;
}

const trollMemory = (page: Page) => inGame(page, (g) => g.kingdom.guardians.troll as Record<string, unknown>);
/** Items the troll has handed over (the chest's grants are not its gift). */
const gifts = (page: Page) =>
	inGame(page, (g) =>
		g.ctx.bus.log.filter((e: { type: string; payload: { source: string } }) => e.type === 'item:granted' && e.payload.source === 'gift').map((e: { payload: { itemId: string } }) => e.payload.itemId),
	);
const roomRecord = (page: Page, id: string) => page.evaluate((id) => (window.__game as unknown as { kingdom: { rooms: Record<string, { stateId: string }> } }).kingdom.rooms[id], id);

test('M3a river: the forest seal, the waystone, a deflected bolt, the toll paid and the river seal', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'm3a-pay', 'renderer=none');

	// The river door is shut behind its seal, and the village waystone stands dark.
	await page.evaluate(() => window.__game!.do('enterRoom', 'seal-stone', 'south'));
	expect(await inGame(page, (g) => g.world.doors.find((d: { id: string }) => d.id === 'river'))).toMatchObject({ sealed: true, blocked: true });
	expect(await inGame(page, (g) => g.kingdom.waystones)).toEqual({});

	// The Old Stag yields; walking on to the seal spares it, and the seal breaks.
	await bringStagLow(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'seal-stone', 'south'));
	expect(await breakSeal(page, 'seal-stone')).toMatchObject({ outcome: 'spared' });
	expect(await inGame(page, (g) => g.world.doors.find((d: { id: string }) => d.id === 'river'))).toMatchObject({ sealed: false, blocked: false });
	expect(await inGame(page, (g) => g.kingdom.waystones)).toEqual({ 'village-square': { lit: true, generation: 1 }, 'mushroom-ring': { lit: true, generation: 1 }, 'seal-stone': { lit: true, generation: 1 } });

	// The waystone home, and back to the seal.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: -4.6, y: 0, z: 4.4 }));
	await press(page, 'interact');
	await page.waitForFunction(() => window.__game!.currentRoom === 'village');
	// Read from WAYSTONES so the walk follows the village stone if it moves again (#334 moved it).
	const home = WAYSTONES['village-square'];
	await teleport(page, home.x, home.z + 1.2);
	await press(page, 'interact');
	await page.waitForFunction(() => window.__game!.currentRoom === 'seal-stone');
	expect(await inGame(page, (g) => g.events.filter((e: string) => e === 'waystone:travel').length)).toBe(2);

	// Through the unsealed door to the river, on foot.
	await walkThrough(page, 'river');
	// The river kit came in after the run started, well before the heir got here.
	expect(await inGame(page, (g) => g.riverKitLoaded)).toBe(true);

	// A perched caster's bolt, swung at in time, goes back and staggers it.
	await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
	const deflect = await inGame(page, (g) => {
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
		const casterId = g.do('spawnPerched', 4, 0);
		for (let i = 0; i < 600; i++) {
			const heir = g.playerPosition;
			const bolt = g.projectiles.find((p: { deflected: boolean }) => !p.deflected);
			if (bolt && Math.hypot(bolt.x - heir.x, bolt.z - heir.z) < 1.4) break;
			g.ctx.entities.player.facing.set(1, 0, 0);
			g.step(1);
		}
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		for (let i = 0; i < 120 && !g.events.includes('deflect:attack'); i++) g.step(1);
		g.step(2);
		return { events: g.events as string[], caster: g.enemies.find((e: { id: string }) => e.id === casterId), hearts: g.hearts.hearts };
	});
	expect(deflect.events).toEqual(expect.arrayContaining(['projectile:deflected', 'deflect:attack']));
	expect(deflect.caster).toMatchObject({ perch: true, health: 1 });
	expect(deflect.hearts).toBe(3);

	// Coins for the toll, picked up off the ground; loot/ answers the troll's request.
	await page.evaluate(() => window.__game!.do('enterRoom', 'bridge-foot'));
	await page.evaluate(() => window.__game!.do('dropLoot', 45));
	await page.waitForFunction(() => window.__game!.pouch === 45);
	await meetTroll(page);
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 12.6 });
		g.step(2);
	});
	await press(page, 'interact');
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } }).guardian.state === 'friendly');
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(15);
	expect(await trollMemory(page)).toMatchObject({ paid: 1, lastOutcome: 'paid' });

	// Over the deck it stepped aside from, and the river seal breaks for the heir who paid.
	await walkThrough(page, 'north');
	expect(await breakSeal(page, 'river-seal')).toMatchObject({ outcome: 'paid' });
	expect(await inGame(page, (g) => g.kingdom.seals['river-seal'])).toMatchObject({ broken: true, generation: 1 });
	// The family hears of it by the fire (#803).
	await expect(page.locator('.home-fire-line')).toContainText('The river seal is broken.', { timeout: 20_000 });
	expect(errors).toEqual([]);
});

test('M3a river: a second kingdom spares the troll, the bridge mends, and its gift comes two generations later', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'm3a-spare', 'renderer=none');

	// Generation 1 brings it low and steps off the deck.
	await meetTroll(page);
	await bringTrollLow(page);
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(1);
	});
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } }).guardian.state === 'friendly');
	expect(await trollMemory(page)).toMatchObject({ spared: 1, slain: 0, lastOutcome: 'spared', gifted: false });
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	await handOver(page, 2);

	// Generation 2: the troll has mended its bridge, the note says why, and it lets the heir past.
	expect(await roomRecord(page, 'ruined-bridge')).toMatchObject({ stateId: 'mended', changedInGeneration: 2 });
	expect(await openInheritedChest(page)).toEqual([expect.stringContaining('On the ruined bridge, the troll has mended every plank. Walk across.')]);
	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge', 'south'));
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('mended');
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } | null }).guardian?.state === 'friendly');
	expect(await inGame(page, (g) => ({ gaps: g.world.gaps.length, planks: g.world.planks.length }))).toEqual({ gaps: 0, planks: 0 });
	await walkThrough(page, 'north');
	expect(await trollMemory(page)).toMatchObject({ lastOutcome: 'passed', gifted: false });
	expect(await gifts(page)).toEqual([]);
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	await handOver(page, 3);

	// Generation 3: walking up to it, the heir is handed the bridge iron, once.
	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge', 'south'));
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } | null }).guardian?.state === 'friendly');
	await inGame(page, (g) => {
		const { x, z } = g.guardian;
		g.ctx.entities.player.teleport({ x: x + 2.4, y: 0, z: z + 2.4 });
		g.step(2);
	});
	expect(await sitThrough(page)).toBeFalsy();
	expect(await gifts(page)).toEqual(['bridge-iron']);
	expect(await inGame(page, (g) => g.magic.items)).toContain('bridge-iron');
	expect(await trollMemory(page)).toMatchObject({ gifted: true });
	expect(errors).toEqual([]);
});

test('M3a river: a third kingdom slays the troll, the bridge falls, and the old ford leads to the river seal', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'm3a-slay', 'renderer=none');

	// The ford is shut by high water while the bridge stands.
	await page.evaluate(() => window.__game!.do('enterRoom', 'toll-house'));
	expect(await inGame(page, (g) => g.world.doors.find((d: { id: string }) => d.id === 'ford'))).toMatchObject({ blocked: true });

	// Generation 1 brings the troll low and strikes once more.
	await meetTroll(page);
	await bringTrollLow(page);
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { hittable: boolean } }).guardian.hittable === true);
	await inGame(page, (g) => {
		const { x, z } = g.guardian;
		g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 1, knockback: 6 });
	});
	expect(await trollMemory(page)).toMatchObject({ slain: 1, lastOutcome: 'slain' });
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	await handOver(page, 2);

	// Generation 2: the span is in the river, the troll is gone, and the way north is shut.
	expect(await roomRecord(page, 'ruined-bridge')).toMatchObject({ stateId: 'fallen', changedInGeneration: 2 });
	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge', 'south'));
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('fallen');
	expect(await inGame(page, (g) => g.guardian)).toBeNull();
	expect(await inGame(page, (g) => g.world.doors.find((d: { id: string }) => d.id === 'north'))).toMatchObject({ blocked: true });

	// The old ford is open from the toll house, and leads round to the seal.
	await page.evaluate(() => window.__game!.do('enterRoom', 'toll-house'));
	expect(await inGame(page, (g) => g.world.doors.find((d: { id: string }) => d.id === 'ford'))).toMatchObject({ blocked: false });
	await walkThrough(page, 'ford');
	await walkThrough(page, 'north');
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('river-seal');

	// Nobody keeps the seal now: it breaks for a heir who never met the troll.
	expect(await breakSeal(page, 'river-seal')).toMatchObject({ outcome: 'passed' });
	expect(await inGame(page, (g) => g.kingdom.seals['river-seal'])).toMatchObject({ broken: true, generation: 2 });
	expect(errors).toEqual([]);
});
