import type { Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

/** The forest gate's x in the back alley, from room data, so the route follows the village layout. */
const GATE_X = ROOMS['back-alley']!.doors.find((d) => d.id === 'north')!.offset;

/** Room-local waypoints per room, steered to with held WASD keys. The last one is past the exit door. */
const ROUTE: [room: string, points: [number, number][]][] = [
	// Along the north side of the alley, clear of the south door, to the north gate.
	['back-alley', [[6, -1], [GATE_X, -1.2], [GATE_X, -6]]],
	// Up from the gate, then east under the pot trail.
	['forest-edge', [[0.5, -0.3], [13, -0.3]]],
	// The open north lane, past its rushers.
	['bramble-path', [[-7, -3], [7, -3], [12, 0]]],
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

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
		await page.waitForFunction((r) => window.__game!.currentRoom !== r, room);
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
	await page.waitForFunction(() => window.__game!.currentRoom === 'woodcutter-camp');
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('cleared');
	// And straight back south through the same door.
	await steer(page, 'woodcutter-camp', 0, 13);
	await page.waitForFunction(() => window.__game!.currentRoom === 'forest-edge');
	expect(errors).toEqual([]);
});

test('the tell on the door ahead rides the screen edge until it comes into view (QA H1)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'forest-a-pins', 'room=back-alley');
	const pin = () =>
		page.evaluate(() => {
			const g = window.__game as Any;
			const o = g.ctx.scene.getObjectByName('tell-pin:east');
			if (!o) return null;
			const v = o.getWorldPosition(o.position.clone()).project(g.ctx.camera);
			return { visible: o.visible as boolean, x: v.x as number, y: v.y as number };
		});
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		const rec = g.ctx.kingdom.room('bramble-path');
		rec.stateId = 'scorched';
		rec.changedInGeneration = 1;
		g.do('enterRoom', 'forest-edge', 'south');
		// Over on the west side: since #208 the east tell sits over its opening and just shows from the south door.
		g.ctx.entities.player.teleport({ x: -8, y: 0, z: 4 });
	});
	// From the west side, the east door's tell is past the right edge: its pin shows inside the frame.
	await expect.poll(async () => (await pin())?.visible, { timeout: 10_000 }).toBe(true);
	const at = (await pin())!;
	expect(Math.abs(at.x)).toBeLessThan(1);
	expect(Math.abs(at.y)).toBeLessThan(1);
	expect(at.x).toBeGreaterThan(0.5);
	// Pins are play UI: they hide for the length of a cinematic and come back after (#146).
	await page.evaluate(() => (window.__game as Any).ctx.bus.emit('cinematic:started', { id: 'test' }));
	await expect.poll(async () => (await pin())?.visible, { timeout: 5_000 }).toBe(false);
	await page.evaluate(() => (window.__game as Any).ctx.bus.emit('cinematic:ended', { id: 'test' }));
	await expect.poll(async () => (await pin())?.visible, { timeout: 5_000 }).toBe(true);
	// No pin for the door the heir just came through.
	expect(await page.evaluate(() => Boolean((window.__game as Any).ctx.scene.getObjectByName('tell-pin:south')))).toBe(false);
	// Near the east door the tell itself is in view, so the pin hides.
	await page.evaluate(() => (window.__game as Any).ctx.entities.player.teleport({ x: 8, y: 0, z: 0 }));
	await expect.poll(async () => (await pin())?.visible, { timeout: 10_000 }).toBe(false);
	expect(errors).toEqual([]);
});

test('the bramble-path lane rushers reach a heir in the south lane (QA P7)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'forest-a-lane-rushers', 'room=bramble-path&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		// In the south lane between the west and middle hedges, right behind the divider from the rushers.
		g.ctx.entities.player.teleport({ x: -2, y: 0, z: 2 });
	});
	// A rusher comes through the divider and gets into melee range south of it.
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const g = window.__game as Any;
					const heir = g.playerPosition;
					return (g.enemies as { kind: string; x: number; z: number }[]).some((e) => e.kind === 'rusher' && e.z > -0.3 && Math.hypot(e.x - heir.x, e.z - heir.z) < 2.6);
				}),
			{ timeout: 10_000 },
		)
		.toBe(true);
	expect(errors).toEqual([]);
});

test('a cinematic cut short by a death never hides the pins in the next run (#155)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'forest-a-cinematic-reset', 'room=back-alley');
	// A cinematic starts and the heir dies before it ends, so cinematic:ended never comes.
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.bus.emit('cinematic:started', { id: 'cut-short' });
		g.do('nextGeneration');
	});
	await page.waitForFunction(() => {
		const g = window.__game as Any;
		if (g.awaitingContinue) g.do('continueRun');
		return g.generation === 2 && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
	});
	// The next run walks into forest-edge with the bramble path changed: its east pin shows.
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		const rec = g.ctx.kingdom.room('bramble-path');
		rec.stateId = 'scorched';
		rec.changedInGeneration = 2;
		g.do('enterRoom', 'forest-edge', 'south');
		// Over on the west side, where the east tell is out of frame (#208).
		g.ctx.entities.player.teleport({ x: -8, y: 0, z: 4 });
	});
	await expect.poll(() => page.evaluate(() => Boolean((window.__game as Any).ctx.scene.getObjectByName('tell-pin:east')?.visible)), { timeout: 10_000 }).toBe(true);
	expect(errors).toEqual([]);
});
