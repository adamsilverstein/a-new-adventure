import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** Run a snippet against the live game. `g` is window.__game with ctx loosely typed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any, arg: any) => T, arg: unknown = null) =>
	page.evaluate(`(${fn.toString()})(window.__game, ${JSON.stringify(arg)})`) as Promise<T>;
/** Let the real loop render `n` frames, so the camera settles. */
const frames = (page: Page, n: number) =>
	page.evaluate((n) => new Promise<void>((done) => {
		const tick = (left: number) => (left <= 0 ? done() : requestAnimationFrame(() => tick(left - 1)));
		tick(n);
	}), n);

test('from the bank, the forest gate is under 20 s of walking', async ({ page }) => {
	await bootGame(page, 'village-walk', 'renderer=none');
	const spot = await inGame(page, (g) => g.loot.bankSpot as { x: number; z: number });
	await inGame(page, (g, s) => g.ctx.entities.player.teleport({ x: s.x, y: 0, z: s.z + 1.2 }), spot);
	// Walk the roads in fixed steps: up the north road, the market street, and across the alley to the gate.
	const seconds = await inGame(page, (g) => {
		const route: Record<string, { x: number; z: number }[]> = {
			village: [
				{ x: -1.5, z: -3 },
				{ x: -1.5, z: -12 },
			],
			'market-street': [{ x: 0, z: -11 }],
			'back-alley': [{ x: -6, z: -5 }],
		};
		let room = g.currentRoom;
		let leg = 0;
		let steps = 0;
		while (g.currentRoom !== 'forest-edge' && steps < 60 * 40) {
			if (g.currentRoom !== room) {
				room = g.currentRoom;
				leg = 0;
				// Enemies would turn the walk into a fight; this measures the road.
				g.do('clearEnemies');
			}
			const legs = route[room] ?? [];
			const p = g.playerPosition;
			let target = legs[leg];
			if (target && Math.hypot(target.x - p.x, target.z - p.z) < 0.4 && leg < legs.length - 1) target = legs[++leg];
			if (!target) break;
			const dx = target.x - p.x;
			const dz = target.z - p.z;
			const l = Math.hypot(dx, dz) || 1;
			g.move(dx / l, dz / l);
			g.step(1);
			steps++;
		}
		g.move(0, 0);
		return steps / 60;
	});
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('forest-edge');
	test.info().annotations.push({ type: 'walk', description: `bank to forest gate: ${seconds.toFixed(1)} s` });
	expect(seconds).toBeLessThan(20);
});

test('the first screen shows the house, the oak, the tell board and a door', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'village-spawn');
	// A changed room, so the tell board stands in the yard.
	await inGame(page, (g) => {
		const r = g.ctx.kingdom.room('well-yard');
		r.stateId = 'flooded';
		r.changedInGeneration = 1;
		g.do('reloadRoom');
	});
	await frames(page, 30);
	const onScreen = await inGame(page, (g) => {
		const out: Record<string, boolean> = {};
		const v = new g.ctx.camera.position.constructor();
		for (const [name, y] of [
			['house', 0],
			['block:oak', 2],
			['tell-board', 1.5],
			['door:north', 1.3],
			['bank', 0.5],
		] as const) {
			const o = g.ctx.scene.getObjectByName(name);
			if (!o) continue;
			o.getWorldPosition(v);
			v.y += y;
			v.project(g.ctx.camera);
			out[name] = Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1;
		}
		return out;
	});
	expect(onScreen).toEqual({ house: true, 'block:oak': true, 'tell-board': true, 'door:north': true, bank: true });
	await test.info().attach('village-spawn', { body: await page.screenshot(), contentType: 'image/png' });
	expect(errors).toEqual([]);
});
