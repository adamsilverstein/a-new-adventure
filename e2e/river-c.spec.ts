import { expect, test } from '@playwright/test';
import { RIVER_SETS } from '../src/systems/world/rooms/river';
import { bootGame } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const SET_C = RIVER_SETS.c;

test('every set C room builds, with its open exits marked', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-c-build', 'renderer=none');
	for (const room of SET_C) {
		const doors = await page.evaluate((id) => {
			const g = window.__game as Any;
			g.do('enterRoom', id);
			return (g.world.doors as { id: string; blocked: boolean }[]).map((d) => ({ id: d.id, blocked: d.blocked, marker: Boolean(g.ctx.scene.getObjectByName(`exit-marker:${d.id}`)) }));
		}, room);
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(room);
		expect(doors.length, room).toBeGreaterThanOrEqual(2);
		for (const d of doors) expect(d.marker, `${room}.${d.id}`).toBe(!d.blocked);
	}
	expect(errors).toEqual([]);
});

test('the old ford is barred from the toll house until the bridge falls', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-c-ford', 'renderer=none');
	const south = () =>
		page.evaluate(() => {
			const g = window.__game as Any;
			g.do('enterRoom', 'old-ford', 'north');
			return (g.world.doors as { id: string; blocked: boolean }[]).find((d) => d.id === 'south')!.blocked;
		});
	expect(await south()).toBe(true);
	// Only old-ford is built: ruined-bridge's `fallen` state is W2-03's, so it is set on the save, never entered.
	await page.evaluate(() => {
		const rec = (window.__game as Any).ctx.kingdom.room('ruined-bridge');
		rec.stateId = 'fallen';
		rec.changedInGeneration = 1;
	});
	expect(await south()).toBe(false);
	expect(errors).toEqual([]);
});

test('every set C room-state builds, with its open exits marked and its barred ones shut (#277)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-c-states', 'renderer=none');
	const states: [string, string, Record<string, boolean>][] = [
		['bridge-foot', 'garden', { west: false, east: false, north: false }],
		['bridge-foot', 'cairn', { west: false, east: false, north: false }],
		['ruined-bridge', 'mended', { south: false, north: false }],
		['ruined-bridge', 'fallen', { south: false, north: true }],
		['old-ford', 'flooded', { south: true, north: false }],
		['old-ford', 'silted', { south: false, north: false }],
		['river-seal', 'overgrown', { south: false, west: false }],
		['river-seal', 'flooded', { south: false, west: false }],
	];
	for (const [room, state, blocked] of states) {
		const doors = await page.evaluate(
			([id, s]) => {
				const g = window.__game as Any;
				Object.assign(g.ctx.kingdom.room(id), { stateId: s, changedInGeneration: 1 });
				g.do('enterRoom', id);
				return {
					state: g.roomState as string,
					doors: (g.world.doors as { id: string; blocked: boolean }[]).map((d) => ({ id: d.id, blocked: d.blocked, marker: Boolean(g.ctx.scene.getObjectByName(`exit-marker:${d.id}`)) })),
				};
			},
			[room, state],
		);
		expect(doors.state, `${room}/${state}`).toBe(state);
		for (const d of doors.doors) {
			expect(d.blocked, `${room}/${state}.${d.id}`).toBe(blocked[d.id]);
			expect(d.marker, `${room}/${state}.${d.id} marker`).toBe(!d.blocked);
		}
		// Put it back, so the next room's doors see base neighbours.
		await page.evaluate((id) => Object.assign((window.__game as Any).ctx.kingdom.room(id), { stateId: 'base' }), room);
	}
	expect(errors).toEqual([]);
});

test('the fallen bridge bars river-seal from the south, and low water opens the ford from the toll house (#277)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-c-chain', 'renderer=none');
	const door = (room: string, id: string, from?: string) =>
		page.evaluate(
			([r, d, f]) => {
				const g = window.__game as Any;
				g.do('enterRoom', r, f);
				return (g.world.doors as { id: string; blocked: boolean }[]).find((x) => x.id === d)!.blocked;
			},
			[room, id, from],
		);
	const set = (room: string, state: string) => page.evaluate(([r, s]) => Object.assign((window.__game as Any).ctx.kingdom.room(r), { stateId: s, changedInGeneration: 1 }), [room, state]);
	expect(await door('river-seal', 'south', 'west')).toBe(false);
	await set('ruined-bridge', 'fallen');
	expect(await door('river-seal', 'south', 'west')).toBe(true);
	expect(await door('toll-house', 'ford', 'east')).toBe(false);
	await set('ruined-bridge', 'base');
	expect(await door('toll-house', 'ford', 'east')).toBe(true);
	await set('old-ford', 'silted');
	expect(await door('toll-house', 'ford', 'east')).toBe(false);
	expect(errors).toEqual([]);
});

/** PR media: `PR_MEDIA=1 npx playwright test river-c -g "media: set C states"` writes the states' shots. */
test('media: set C states', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'river-c-states-media');
	await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
	const shots: [string, string, string, number, number][] = [
		['bridge-foot', 'garden', 'garden', 2.5, 1.5],
		['bridge-foot', 'cairn', 'cairn', -2, 0.5],
		// From the bank: stepping on the deck would start the fight.
		['ruined-bridge', 'mended', 'mended-deck', 0, 11.6],
		['ruined-bridge', 'fallen', 'fallen-stub', 0, 6],
		['old-ford', 'flooded', 'flooded-crossing', -5, 0.5],
		['old-ford', 'silted', 'silted-crossing', -5, 4.8],
		['river-seal', 'overgrown', 'overgrown', -4, 1],
		['river-seal', 'flooded', 'flooded-landing', 0, 2.5],
	];
	for (const [room, state, label, x, z] of shots) {
		await page.evaluate(
			([id, s]) => {
				const g = window.__game as Any;
				Object.assign(g.ctx.kingdom.room(id), { stateId: s, changedInGeneration: 1 });
				g.do('enterRoom', id);
			},
			[room, state],
		);
		await page.evaluate(([px, pz]) => (window.__game!.ctx as Any).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
		await page.waitForTimeout(900);
		await page.screenshot({ path: `docs/pr-media/277/${room}-${label}.png` });
		// Back to base, so the next shot's door tells show only its own room's change.
		await page.evaluate((id) => Object.assign((window.__game as Any).ctx.kingdom.room(id), { stateId: 'base' }), room);
	}
});

/** PR media: `PR_MEDIA=1 npx playwright test river-c -g media` writes a shot of every set C room. */
test('media: set C rooms', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'river-c-media');
	await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
	const shots: [string, string, number, number][] = [
		['bridge-foot', 'entry', 0, 2],
		['ruined-bridge', 'south', 0, 11.5],
		['ruined-bridge', 'deck', 0, -3],
		['ruined-bridge', 'north', 0, -11.5],
		['old-ford', 'south', -6, 6.5],
		['old-ford', 'crossing', -5, 0.5],
		['old-ford', 'north', 4, -6.5],
		['river-seal', 'entry', 0, 5],
	];
	for (const [room, label, x, z] of shots) {
		await page.evaluate((id) => window.__game!.do('enterRoom', id), room);
		await page.evaluate(([px, pz]) => (window.__game!.ctx as Any).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
		await page.waitForTimeout(900);
		await page.screenshot({ path: `docs/pr-media/269/${room}-${label}.png` });
	}
});
