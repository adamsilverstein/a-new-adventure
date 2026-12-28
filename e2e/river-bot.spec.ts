import type { Page } from '@playwright/test';
import { RECIPES } from '../src/systems/juice/recipes';
import { ROOMS } from '../src/systems/world/rooms';
import type { RoomDef } from '../src/systems/world/rooms/types';
import { expect, gotoGame, test } from './game';
import { arrival, FAMILIES, flowField, HEIRS, legs, outward, playRoom, type BotArgs } from './river-bot';

/**
 * The scripted heir keeps thinking while a blow's pause freezes the game, as a player does, so a pause cut short
 * costs it time to answer. juice/'s pause budget refills with real time, which hand-stepped frames don't pass: the
 * bot hands it over, or later pauses shrink to a frame or two and a room measures deadlier than it plays.
 */
test('the scripted heir gets the pauses a player gets, all the way through a fight', async ({ page }) => {
	const leg = legs('river').find((l) => l.room === 'toll-house')!;
	const room = ROOMS[leg.room]!;
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=bot-pauses');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => {
		const g = window.__game as unknown as { juice: { lastHitStop: number }; ctx: { bus: { on(type: string, fn: () => void): void } } };
		const pauses: number[] = ((window as unknown as { __pauses: number[] }).__pauses = []);
		for (const blow of ['player:damaged', 'enemy:died']) g.ctx.bus.on(blow, () => pauses.push(g.juice.lastHitStop));
	});
	const args: BotArgs = {
		room: leg.room,
		entry: leg.entry,
		from: room.doors.find((d) => d.id === leg.entry)!.to,
		field: flowField(room, arrival(room, leg.exit!)),
		stops: room.states.base!.props.filter((p) => p.kind === 'pot' || p.kind === 'barrel').map((p) => ({ id: p.id, x: p.x, z: p.z, field: flowField(room, { x: p.x, z: p.z }) })),
		out: outward(room, leg.exit!),
		seed: 1,
		gameSpeed: 1,
		// As Assist does, so the heir lives through enough blows to run the budget dry.
		damageTaken: 0.5,
		heir: HEIRS.find((h) => h.id === 'steady')!,
		family: FAMILIES.find((f) => f.id === 'middle')!,
	};
	const visit = await page.evaluate(playRoom, args);
	const pauses = await page.evaluate(() => (window as unknown as { __pauses: number[] }).__pauses);
	expect(pauses.length, `heavy blows in ${JSON.stringify(visit)}`).toBeGreaterThan(3);
	// Two blows close together may trim one a little.
	expect(Math.min(...pauses), `pauses: ${pauses.join(' ')}`).toBeGreaterThanOrEqual(Math.min(RECIPES.playerDamaged.hitStop, RECIPES.enemyDied.hitStop) - 1);
});

/** A visit to a room with nobody in it, so only the heir's own choices tell two of them apart. */
const stroll = (seed: number, change: (room: RoomDef) => void = () => {}): BotArgs => {
	const leg = legs('river').find((l) => l.room === 'fishers-hut')!;
	const room = structuredClone(ROOMS[leg.room]!);
	change(room);
	return { room: leg.room, entry: leg.entry, from: room.doors.find((d) => d.id === leg.entry)!.to, field: flowField(room, arrival(room, leg.exit!)), stops: [], out: outward(room, leg.exit!), seed, gameSpeed: 1, damageTaken: 1, heir: HEIRS.find((h) => h.id === 'new')! };
};
const visit = async (page: Page, args: BotArgs) => {
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=bot-stroll');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	return page.evaluate(playRoom, args);
};

/** Unmixed, seeds eleven apart gave the same visit to within a frame or two, and the first answer to an enemy was the same for all. */
test('seeds are different visits, however they are spaced', async ({ page }) => {
	const seconds = new Set<number>();
	for (const seed of [1, 12, 23, 34]) seconds.add((await visit(page, stroll(seed))).seconds);
	expect(seconds.size, `seconds: ${[...seconds].join(' ')}`).toBeGreaterThan(2);
});

test('the scripted heir walks on from the spot of a pot that is gone', async ({ page }) => {
	// The way was worked out with a pot where the heir now stands, as after smashing one.
	const leg = legs('river').find((l) => l.room === 'fishers-hut')!;
	const at = arrival(ROOMS[leg.room]!, leg.entry);
	const result = await visit(page, stroll(1, (room) => room.states.base.props.push({ id: 'gone', kind: 'pot', x: at.x, z: at.z })));
	expect(result).toMatchObject({ stuck: false, exited: true });
});

test('a visit fails loudly when the scripted heir stands idle in front of an enemy', async ({ page }) => {
	const args = stroll(1);
	// Nowhere to walk to at all, under a caster across the water.
	args.field.next.fill(-1);
	args.field.hole.fill(1);
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=bot-idle');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate((room) => {
		const g = window.__game as unknown as { do(name: string, ...args: unknown[]): unknown; ctx: { bus: { on(type: string, fn: (e: { roomId: string }) => void): void } } };
		g.ctx.bus.on('room:entered', (e) => {
			if (e.roomId === room) g.do('spawnPerched', 0, 0);
		});
	}, args.room);
	await expect(page.evaluate(playRoom, args)).rejects.toThrow(/stood idle/);
});

/** Five seconds across water from a rusher it can't get at, and it leaves it. Once on the rusher's side it used to let itself be hit until it fell. */
test('the scripted heir answers an enemy it had given up on, once that one gets to it', async ({ page }) => {
	const room = structuredClone(ROOMS['heron-island']!);
	room.states.base = room.states.flooded!;
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=bot-given-up');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { kingdom: { room(id: string): { stateId: string } } } };
		g.ctx.kingdom.room('heron-island').stateId = 'flooded';
	});
	// The pots on the west bank keep the heir there long enough.
	const stops = room.states.base.props.filter((p) => p.id.startsWith('bank-pot')).map((p) => ({ id: p.id, x: p.x, z: p.z, field: flowField(room, { x: p.x, z: p.z }) }));
	const result = await page.evaluate(playRoom, { room: 'heron-island', entry: 'west', from: 'stepping-stones', field: flowField(room, { x: 0.5, z: 0 }), stops, out: null, seed: 1, gameSpeed: 1, damageTaken: 1, heir: HEIRS.find((h) => h.id === 'new')!, family: FAMILIES.find((f) => f.id === 'middle')! } satisfies BotArgs);
	expect(result).toMatchObject({ died: false });
	expect(result.kills).toBeGreaterThanOrEqual(2);
});

/** The hint and the ring are there for everyone to see, so a new heir who never answers either measures a keelback's room deadlier than it plays. */
test('a new heir strikes out of a dash and gets out from under the claw, once they have seen the hint', async ({ page }) => {
	const leg = legs('river').find((l) => l.room === 'toll-house')!;
	const room = ROOMS[leg.room]!;
	const args: BotArgs = { ...stroll(1), room: leg.room, entry: leg.entry, from: room.doors.find((d) => d.id === leg.entry)!.to, field: flowField(room, arrival(room, leg.exit!)), out: outward(room, leg.exit!), family: FAMILIES.find((f) => f.id === 'first-river')! };
	const result = await visit(page, args);
	expect(result).toMatchObject({ died: false, exited: true, kills: 2 });
	expect(result.breaks).toBeGreaterThanOrEqual(2);
	// The first slam may land while they are still reading.
	expect(result.hits).toBeLessThanOrEqual(2);
});
