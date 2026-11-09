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
