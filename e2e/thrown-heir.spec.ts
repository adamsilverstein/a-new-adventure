import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// A blow never carries the heir out of a room: it would end the fight. Only their own feet do.

type Hook = GameHook & {
	cinematic: string | null;
	world: { doors: { id: string; blocked: boolean }[] };
	ctx: { bus: { emit(e: string, p: object): void; on(e: string, f: () => void): void }; entities: { player: { teleport(to: object): void } } };
};
const DOORS = {
	north: { x: 0, z: -1 },
	south: { x: 0, z: 1 },
	east: { x: 1, z: 0 },
	west: { x: -1, z: 0 },
};

/** In `room`, `depth` metres from the wall line of its door on `side`, after a blow of `knockback` straight at that door. */
const strike = (page: Page, room: string, side: keyof typeof DOORS, act: 'stand' | 'walk' | 'dash', depth = 1.5) =>
	page.evaluate(
		({ room, side, out, act, depth }) => {
			const g = window.__game as unknown as Hook;
			g.do('enterRoom', 'village');
			g.do('enterRoom', room, side);
			g.do('healPlayer', 9);
			// Walked in and turned back, so the door they came by takes them again.
			const { x, z } = g.playerPosition!;
			const { teleport } = g.ctx.entities.player;
			teleport({ x: x - out.x * 3, y: 0, z: z - out.z * 3 });
			g.step(1);
			teleport({ x: x + out.x * (1.5 - depth), y: 0, z: z + out.z * (1.5 - depth) });
			if (act === 'walk') g.move(out.x, out.z);
			const p = g.playerPosition!;
			g.ctx.bus.emit('enemy:attack', { id: 'test', origin: { x: p.x - out.x * 0.5, y: 0.5, z: p.z - out.z * 0.5 }, direction: { ...out, y: 0 }, radius: 1, damage: 0.25, knockback: 13 });
			if (act === 'dash') {
				g.move(out.x, out.z);
				g.press('dash', true);
			}
			let steps = 0;
			let furthest = 0;
			while (g.currentRoom === room && steps < 90) {
				furthest = Math.max(furthest, (g.playerPosition!.x - x) * out.x + (g.playerPosition!.z - z) * out.z);
				g.step(1);
				if (steps++ === 1) g.press('dash', false);
			}
			g.move(0, 0);
			return { left: g.currentRoom !== room, steps, depth: 1.5 - furthest };
		},
		{ room, side, out: DOORS[side], act, depth },
	);

test('a blow stops the heir at the threshold of any door; they leave by walking once it is over, or by a dash', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'thrown-heir', 'renderer=none');
	for (const [room, side] of [['guardian-glade', 'south'], ['ruined-bridge', 'south'], ['ruined-bridge', 'north'], ['pot-corridor', 'east'], ['pot-corridor', 'west']] as const) {
		const stood = await strike(page, room, side, 'stand');
		expect(stood, `${room} ${side}`).toMatchObject({ left: false });
		// Thrown all the way to it, and no further than just short of its lit floor.
		expect(stood.depth, `${room} ${side}`).toBeGreaterThan(1);
		expect(stood.depth, `${room} ${side}`).toBeLessThan(1.15);
	}
	const walked = await strike(page, 'pot-corridor', 'east', 'walk');
	expect(walked.left).toBe(true);
	// The throw first: about a third of a second.
	expect(walked.steps).toBeGreaterThan(12);
	expect(walked.steps).toBeLessThan(40);
	const dashed = await strike(page, 'pot-corridor', 'east', 'dash');
	expect(dashed.left).toBe(true);
	expect(dashed.steps).toBeLessThan(8);
	expect(errors).toEqual([]);
});

for (const [room, side, z] of [['guardian-glade', 'south', 11.3], ['ruined-bridge', 'south', 11.3]] as const) {
	test(`the guardian of ${room} can't knock an idle heir out of its ${side} door`, async ({ page }) => {
		await bootGame(page, `thrown-${room}`, 'renderer=none');
		const seen = await page.evaluate(
			({ room, side, z }) => {
				const g = window.__game as unknown as Hook;
				let hits = 0;
				g.ctx.bus.on('player:damaged', () => hits++);
				g.do('enterRoom', room, side);
				for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: z - 4 });
				g.step(1);
				g.ctx.entities.player.teleport({ x: 0, y: 0, z });
				for (let i = 0; i < 1500 && g.currentRoom === room; i++) {
					g.do('healPlayer', 9);
					g.step(1);
				}
				return { room: g.currentRoom, hits };
			},
			{ room, side, z },
		);
		expect(seen.room).toBe(room);
		expect(seen.hits).toBeGreaterThan(1);
	});
}
