import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { RIVER_SETS, ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Each door as built: whether world/ bars it, and which marker it carries. */
const doorLooks = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Any;
		return (g.world.doors as { id: string; blocked: boolean }[]).map((d) => {
			const door = g.ctx.scene.getObjectByName(`door:${d.id}`);
			return { id: d.id, blocked: d.blocked, barred: Boolean(door?.getObjectByName('exit-barred')), arrows: Boolean(door?.getObjectByName('exit-arrow')) };
		});
	});

for (const roomId of RIVER_SETS.a) {
	test(`${roomId}: every door carries an exit marker, barred doors a barred one (#192, #209)`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await bootGame(page, `river-a-${roomId}`, `room=${roomId}&renderer=none`);
		await page.evaluate(() => (window.__game as Any).do('setSettings', { damageTaken: 0 }));
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(roomId);
		const looks = await doorLooks(page);
		expect(looks.map((d) => d.id).sort()).toEqual(ROOMS[roomId]!.doors.map((d) => d.id).sort());
		for (const d of looks) expect({ id: d.id, barred: d.barred, arrows: d.arrows }).toEqual({ id: d.id, barred: d.blocked, arrows: !d.blocked });
		expect(errors).toEqual([]);
	});
}

// Changed states (#275): each builds clean, with every open exit marked and every barred one barred.
for (const roomId of RIVER_SETS.a) {
	for (const stateId of Object.keys(ROOMS[roomId]!.states).filter((s) => s !== 'base')) {
		test(`${roomId}/${stateId}: builds with every exit marked and its prize glinting`, async ({ page }) => {
			const errors: string[] = [];
			page.on('pageerror', (e) => errors.push(e.message));
			await bootGame(page, `river-a-${roomId}-${stateId}`, `room=${roomId}&renderer=none`);
			await page.evaluate(
				([id, state]) => {
					const g = window.__game as Any;
					g.do('setSettings', { damageTaken: 0 });
					Object.assign(g.ctx.kingdom.room(id), { stateId: state, changedInGeneration: 1 });
					g.do('reloadRoom');
				},
				[roomId, stateId],
			);
			expect(await page.evaluate(() => window.__game!.roomState)).toBe(stateId);
			const looks = await doorLooks(page);
			expect(looks.map((d) => d.id).sort()).toEqual(ROOMS[roomId]!.doors.map((d) => d.id).sort());
			for (const d of looks) expect({ id: d.id, barred: d.barred, arrows: d.arrows }).toEqual({ id: d.id, barred: d.blocked, arrows: !d.blocked });
			// The state's prize is built, with its glint.
			expect(await page.evaluate(() => (window.__game as Any).ctx.scene.getObjectByName('prize-glint') !== undefined)).toBe(true);
			expect(errors).toEqual([]);
		});
	}
}

test('the barred ferry at willow-gate answers a heir who walks into it', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-a-ferry', 'room=willow-gate&renderer=none');
	const got = await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		g.do('clearEnemies');
		const answers: string[] = [];
		g.ctx.bus.on('bark:show', ({ id }: Any) => answers.push(`line:${id}`));
		g.ctx.bus.on('fx:sound', ({ cue }: Any) => cue === 'blocked' && answers.push(`sound:${cue}`));
		// On the jetty's far end, under the ferry door.
		g.ctx.entities.player.teleport({ x: -5, y: 0, z: -6.4 });
		g.move(0, -1);
		g.step(90);
		g.move(0, 0);
		return { room: g.currentRoom as string, answers };
	});
	expect(got.room).toBe('willow-gate');
	expect(got.answers.some((a) => a.startsWith('line:door-blocked'))).toBe(true);
	expect(got.answers).toContain('sound:blocked');
	expect(errors).toEqual([]);
});

// Greybox shots for the PR: `SHOTS=1 npx playwright test river-a`.
test.describe('greybox shots', () => {
	test.skip(!process.env.SHOTS, 'only when SHOTS=1');
	for (const roomId of RIVER_SETS.a) {
		test(`shoot ${roomId}`, async ({ page }) => {
			test.setTimeout(120_000);
			await page.setViewportSize({ width: 1280, height: 800 });
			await bootGame(page, `river-a-shot-${roomId}`, `room=${roomId}`);
			await page.evaluate(() => (window.__game as Any).do('setSettings', { damageTaken: 0 }));
			await page.waitForTimeout(2500);
			mkdirSync('docs/pr-media/267', { recursive: true });
			await page.screenshot({ path: `docs/pr-media/267/${RIVER_SETS.a.indexOf(roomId) + 1}-${roomId}.png` });
		});
	}
});
