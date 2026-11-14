import { expect, test, type Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame } from './game';

/** The two Medium findings from M3a QA (#336): the map's description line, and what a barred door says. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Walk the heir into `doorId` of the room they are in, and return what the door said. */
async function tryDoor(page: Page, roomId: string, doorId: string, states: Record<string, string> = {}): Promise<{ room: string; lines: string[] }> {
	const room = ROOMS[roomId]!;
	const door = room.doors.find((d) => d.id === doorId)!;
	const north = door.side === 'north';
	const at = { x: door.offset, y: 0, z: (north ? -1 : 1) * (room.size.depth / 2 - 1.3) };
	return page.evaluate(
		({ states, at, north }) => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			for (const [id, stateId] of Object.entries(states)) Object.assign(g.ctx.kingdom.room(id), { stateId, changedInGeneration: 1 });
			g.do('reloadRoom');
			g.do('clearEnemies');
			const lines: string[] = [];
			g.ctx.bus.on('bark:show', ({ id, text }: Any) => id === 'door-blocked' && lines.push(text));
			g.ctx.entities.player.teleport(at);
			g.move(0, north ? -1 : 1);
			g.step(90);
			g.move(0, 0);
			return { room: g.currentRoom as string, lines };
		},
		{ states, at, north },
	);
}

test.describe('a barred door says why (#336)', () => {
	test("the seal room's south door, once the bridge has fallen", async ({ page }) => {
		await bootGame(page, 'qa-door-bridge', 'room=river-seal&renderer=none');
		const got = await tryDoor(page, 'river-seal', 'south', { 'ruined-bridge': 'fallen' });
		expect(got).toEqual({ room: 'river-seal', lines: ['Barred shut. The bridge has fallen into the river.'] });
	});

	test("the toll house's ford door, while the ford is too deep", async ({ page }) => {
		await bootGame(page, 'qa-door-ford', 'room=toll-house&renderer=none');
		const got = await tryDoor(page, 'toll-house', 'ford');
		expect(got).toEqual({ room: 'toll-house', lines: ['Barred shut. The ford runs too deep to cross.'] });
	});

	test('the ferry door keeps the general line: the ferryman has to come back', async ({ page }) => {
		await bootGame(page, 'qa-door-ferry', 'room=willow-gate&renderer=none');
		const got = await page.evaluate(() => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			g.do('clearEnemies');
			const lines: string[] = [];
			g.ctx.bus.on('bark:show', ({ id, text }: Any) => id === 'door-blocked' && lines.push(text));
			// On the jetty's far end, under the ferry door (as in river-a.spec.ts).
			g.ctx.entities.player.teleport({ x: -5, y: 0, z: -6.4 });
			g.move(0, -1);
			g.step(90);
			g.move(0, 0);
			return lines;
		});
		expect(got).toEqual(['Barred shut. Something on the other side has to change first.']);
	});
});
