import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

interface TrollInfo {
	guardianId: string;
	form: string;
	state: string;
	health: number | null;
	maxHealth: number | null;
	hittable: boolean;
	x: number;
	z: number;
	slams: number;
	stuckClubs: number;
	floor: { x: number; z: number; w: number; d: number } | null;
}

type TrollHook = GameHook & {
	guardian: TrollInfo | null;
	kingdom: { guardians: Record<string, { spared: number; slain: number; disposition: string }> };
	emit(type: string, payload: unknown): void;
	ctx: { entities: { player: { teleport(p: object): void } }; bus: { log: { type: string; payload: Record<string, unknown> }[] } };
};

const troll = (page: Page) => page.evaluate(() => (window.__game as TrollHook).guardian);
const cues = (page: Page) =>
	page.evaluate(() => (window.__game as TrollHook).ctx.bus.log.filter((e) => e.type === 'fx:sound').map((e) => e.payload.cue as string));
/** Teleport the heir to z on the deck's centre line (the stand-in deck runs x -2.5 to 2.5, z -11 to 11). */
const heirAt = (page: Page, z: number) => page.evaluate((at) => (window.__game as TrollHook).ctx.entities.player.teleport({ x: 0, y: 0, z: at }), z);
/** Off the deck beside it, clear of the doors at either end. */
const offDeck = (page: Page) => page.evaluate(() => (window.__game as TrollHook).ctx.entities.player.teleport({ x: 5, y: 0, z: 8 }));

/** Onto the bridge, heir off the south end of the deck, with the troll at the deck's south end. */
async function meetTroll(page: Page, kingdom: string): Promise<TrollInfo> {
	await bootGame(page, kingdom, 'room=ruined-bridge&renderer=none');
	await offDeck(page);
	await page.evaluate(() => (window.__game as TrollHook).do('spawnGuardian', 'troll', 0, 8));
	return (await troll(page))!;
}

/**
 * Bring it to sit through combat/: one big blow whenever its club is stuck or
 * it is recovering from a throw (its openings), and keep the heir alive and
 * on the deck, crowding it so its slams miss.
 */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as TrollHook;
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z - 1.5 }, direction: { x: 0, y: 0, z: 1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z - 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	expect((await troll(page))?.state).toBe('kneel');
}

test('the troll guards its deck until the heir steps on, then fights with its own moves and cues', async ({ page }) => {
	const first = await meetTroll(page, 'troll-fight');
	expect(first).toMatchObject({ form: 'troll', state: 'guard', maxHealth: 40, hittable: true });
	await page.waitForTimeout(800);
	expect((await troll(page))?.state).toBe('guard');

	// Onto the deck, at club length: the fight starts and the first move is a slam.
	await heirAt(page, 3.6);
	await page.waitForFunction(() => (window.__game as TrollHook).guardian?.state === 'slam-tell');
	await page.waitForFunction(() => ((window.__game as TrollHook).guardian?.slams ?? 0) >= 1);
	// Crowd it for a sweep.
	await page.evaluate(() => {
		const g = window.__game as TrollHook;
		for (let i = 0; i < 1200 && !g.ctx.bus.log.some((e) => e.type === 'fx:sound' && e.payload.cue === 'troll-snort'); i++) {
			const { x, z } = g.guardian!;
			g.ctx.entities.player.teleport({ x, y: 0, z: z - 2.4 });
			g.do('healPlayer', 3);
			g.step(1);
		}
	});
	const heard = await cues(page);
	expect(heard).toEqual(expect.arrayContaining(['troll-heave', 'troll-slam', 'troll-snort']));
	expect(heard.filter((c) => c.startsWith('guardian-'))).toEqual([]);
});

test('sat down, a spell never slays it, and stepping off the deck spares it', async ({ page }) => {
	await meetTroll(page, 'troll-spare');
	await heirAt(page, 4);
	await bringLow(page);
	expect(await cues(page)).toContain('troll-sit');
	await page.waitForFunction(() => (window.__game as TrollHook).guardian?.hittable === true);
	// A stray Ember bolt is absorbed.
	await page.evaluate(() => {
		const g = window.__game as TrollHook;
		const { x, z } = g.guardian!;
		g.emit('spell:attack', { id: 'ember#e2e', origin: { x, y: 0.5, z }, direction: { x: 0, y: 0, z: 1 }, radius: 1.5, damage: 50, knockback: 4 });
	});
	expect((await troll(page))?.state).toBe('kneel');

	// Step off the deck, still in the room.
	await offDeck(page);
	await page.waitForFunction(() => (window.__game as TrollHook).guardian?.state === 'friendly');
	const g = await page.evaluate(() => ({ room: (window.__game as TrollHook).currentRoom, memory: (window.__game as TrollHook).kingdom.guardians.troll }));
	expect(g.room).toBe('ruined-bridge');
	expect(g.memory).toMatchObject({ spared: 1, slain: 0, disposition: 'friendly' });
	expect((await troll(page))?.hittable).toBe(false);
});

test('one deliberate swing after the grace slays it', async ({ page }) => {
	await meetTroll(page, 'troll-slay');
	await heirAt(page, 4);
	await bringLow(page);
	await page.waitForFunction(() => (window.__game as TrollHook).guardian?.hittable === true);
	await page.evaluate(() => {
		const g = window.__game as TrollHook;
		const { x, z } = g.guardian!;
		g.emit('player:attack', { origin: { x, y: 0.5, z: z - 1.5 }, direction: { x: 0, y: 0, z: 1 }, radius: 1.2, damage: 1, knockback: 6 });
	});
	expect((await troll(page))?.state).toBe('fallen');
	expect(await cues(page)).toContain('troll-fall');
	expect((await page.evaluate(() => (window.__game as TrollHook).kingdom.guardians.troll))).toMatchObject({ slain: 1 });
});
