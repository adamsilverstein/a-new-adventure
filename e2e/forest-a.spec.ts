import { expect, test, type Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame } from './game';

/** The back alley's north gate into the forest, read from the room data so village layout changes don't break the walk. */
const GATE_X = ROOMS['back-alley']!.doors.find((d) => d.to === 'forest-edge')!.offset;

/** Room-local waypoints per room, steered to with held WASD keys. The last one is past the exit door. */
const ROUTE: [room: string, points: [number, number][]][] = [
	// Along the north side of the alley to the north gate, wherever the village layout puts it.
	['back-alley', [[6, -1], [GATE_X, -1.2], [GATE_X, -6]]],
	// Up from the gate, then east under the pot trail.
	['forest-edge', [[0.5, -0.3], [13, -0.3]]],
	// The open north lane, past its rushers.
	['bramble-path', [[-7, -3], [7, -3], [12, 0]]],
];

const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' } as const;

/** Hold the keys that point from the heir towards (x, z) until it gets there or the room changes. */
async function steer(page: Page, room: string, x: number, z: number): Promise<void> {
	const held = new Set<string>();
	const hold = async (key: string, on: boolean) => {
		if (on && !held.has(key)) await page.keyboard.down(key);
		if (!on && held.has(key)) await page.keyboard.up(key);
		if (on) held.add(key);
		else held.delete(key);
	};
	const deadline = Date.now() + 12_000;
	try {
		while (Date.now() < deadline) {
			const s = await page.evaluate(() => ({ room: window.__game!.currentRoom, p: window.__game!.playerPosition }));
			if (s.room !== room || !s.p) return;
			const dx = x - s.p.x;
			const dz = z - s.p.z;
			if (Math.hypot(dx, dz) < 0.5) return;
			await hold(KEYS.right, dx > 0.25);
			await hold(KEYS.left, dx < -0.25);
			await hold(KEYS.down, dz > 0.25);
			await hold(KEYS.up, dz < -0.25);
			await page.waitForTimeout(40);
		}
		throw new Error(`stuck in ${room} on the way to (${x}, ${z})`);
	} finally {
		for (const key of [...held]) await page.keyboard.up(key);
	}
}

test('walk from the village through the north gate to ember-hollow', async ({ page }) => {
	test.setTimeout(60_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	// No WebGL: software GL draws these rooms at a frame or two a second, too slow to steer by.
	await bootGame(page, 'forest-a-walk', 'room=back-alley&renderer=none');
	// The damage assist, so a rusher on the way can't end the walk; movement is all real key presses.
	await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
	for (const [room, points] of ROUTE) {
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(room);
		for (const [x, z] of points) await steer(page, room, x, z);
		await page.waitForFunction((r) => window.__game!.currentRoom !== r, room, { timeout: 5_000 });
	}
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('ember-hollow');
	expect(errors).toEqual([]);
});

test('once the woodcutters clear their camp, the shortcut walks home both ways', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'forest-a-shortcut', 'room=forest-edge&renderer=none');
	await page.evaluate(() => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const rec = g.ctx.kingdom.room('woodcutter-camp');
		rec.stateId = 'cleared';
		rec.changedInGeneration = 1;
		g.do('reloadRoom');
		g.do('setSettings', { damageTaken: 0 });
	});
	// forest-edge's own state still lists the bar; the camp's cleared state opens it from this side too.
	await steer(page, 'forest-edge', 0, -5.5);
	await steer(page, 'forest-edge', 0, -10);
	await page.waitForFunction(() => window.__game!.currentRoom === 'woodcutter-camp', null, { timeout: 5_000 });
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('cleared');
	// And straight back south through the same door.
	await steer(page, 'woodcutter-camp', 0, 13);
	await page.waitForFunction(() => window.__game!.currentRoom === 'forest-edge', null, { timeout: 5_000 });
	expect(errors).toEqual([]);
});
