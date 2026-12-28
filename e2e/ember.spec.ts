import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

type Logged = { type: string; payload: Record<string, unknown> };
type EmberHook = GameHook & {
	magic: { items: string[]; stacks: Record<string, number>; offer: string | null; shrineTaken: boolean; cooldownLeftMs: number; bolts: unknown[] };
	enemies: { id: string; health: number; x: number; z: number }[];
	awaitingContinue: number | null;
	kingdom: { rooms: Record<string, { scuffs: { kind: string; generation: number }[] }> };
	ctx: {
		bus: { log: Logged[]; emit(type: string, payload: unknown): void };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
	};
};
const game = <T>(page: Page, fn: (g: EmberHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const count = (page: Page, type: string) => page.evaluate((t) => window.__game!.events.filter((e) => e === t).length, type);

/** Put the heir at (x, z) facing +x. */
async function place(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(
		([px, pz]) => {
			const g = window.__game as EmberHook;
			g.ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.ctx.entities.player.facing.set(1, 0, 0);
		},
		[x, z] as const,
	);
}

/** What world/ emits when the heir opens the ember-hollow chest (#53 builds the room's props). */
async function openEmberChest(page: Page): Promise<void> {
	await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
	await page.waitForFunction(() => (window.__game as EmberHook).magic.stacks['ember-charm'] === 1);
}

async function waitForCooldown(page: Page): Promise<void> {
	await page.waitForFunction(() => (window.__game as EmberHook).magic.cooldownLeftMs === 0);
}

test('Cast does nothing until the family has a spell', async ({ page }) => {
	await bootGame(page, 'ember-none', 'renderer=none');
	await page.keyboard.press('KeyQ');
	await page.evaluate(() => window.__game!.step(10));
	expect(await count(page, 'player:cast')).toBe(0);
	expect(await count(page, 'spell:cast')).toBe(0);
});

test('Ember smashes pots, burns a bramble and hurts an enemy; a press inside the cooldown does nothing', async ({ page }) => {
	await bootGame(page, 'ember-cast', 'renderer=none');
	await openEmberChest(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));

	// The row of pots across the corridor at x = -2. Two presses in one evaluate, so the second lands inside the cooldown however slow the page.
	await place(page, -5, 0);
	const cooldown = await game(page, (g) => {
		for (let i = 0; i < 2; i++) {
			g.press('cast', true);
			g.step(1);
			g.press('cast', false);
			g.step(1);
		}
		return g.magic.cooldownLeftMs;
	});
	expect(cooldown).toBeGreaterThan(1000);
	expect(await count(page, 'player:cast')).toBe(2);
	expect(await count(page, 'spell:cast')).toBe(1);
	await page.waitForFunction(() => window.__game!.events.includes('breakable:smashed'));
	const attack = await game(page, (g) => g.ctx.bus.log.find((e) => e.type === 'spell:attack')!.payload);
	expect(attack).toMatchObject({ spellId: 'ember', damage: 2, burns: true });

	// A bramble in the cleared lane.
	await waitForCooldown(page);
	const smashed = await count(page, 'breakable:smashed');
	await page.evaluate(() => window.__game!.do('devBramble', -2.5, 0));
	await place(page, -5, 0);
	await page.keyboard.press('KeyQ');
	await page.waitForFunction((n) => window.__game!.events.filter((e) => e === 'breakable:smashed').length > n, smashed);
	// The burst can catch a leftover pot beside the bramble too, so look for the bramble among the new smashes.
	await page.waitForFunction(() => (window.__game as EmberHook).ctx.bus.log.some((e) => e.type === 'breakable:smashed' && e.payload.kind === 'bramble'));

	// The corridor's weak rusher at x = 2.5.
	await waitForCooldown(page);
	await place(page, -1, 0);
	await page.keyboard.press('KeyQ');
	// The bolt's hit on the rusher, credited to the spell (other hits may land on it while the page is slow).
	await page.waitForFunction(() =>
		(window.__game as EmberHook).ctx.bus.log.some((e) => e.type === 'combat:hit' && String(e.payload.attackerId).startsWith('ember#') && e.payload.team === 'enemy'),
	);
	const hit = await game(page, (g) => g.ctx.bus.log.find((e) => e.type === 'combat:hit' && String(e.payload.attackerId).startsWith('ember#') && e.payload.team === 'enemy')!.payload);
	expect(hit.amount).toBe(2);
});

test('the shrine grants once per generation, and stack 2 when it offers an item the family has', async ({ page }) => {
	await bootGame(page, 'ember-shrine', 'renderer=none');
	const shrine = () => game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'shrine', kind: 'shrine', roomId: 'mushroom-ring', position: { x: 0, y: 0, z: 0 } }));
	const grants = () => game(page, (g) => g.ctx.bus.log.filter((e) => e.type === 'item:granted' && e.payload.source === 'shrine').map((e) => e.payload));

	const first = (await game(page, (g) => g.magic.offer))!;
	await shrine();
	await shrine();
	expect(await grants()).toEqual([{ itemId: first, source: 'shrine', stack: 1 }]);

	// The family already owns one of everything the shrine offers, so the next heir's offer is a second copy.
	await game(page, (g) => {
		for (const itemId of ['ember-charm', 'fleet-feather', 'lodestone', 'heartwood-acorn']) {
			if (!g.magic.stacks[itemId]) g.ctx.bus.emit('item:granted', { itemId, source: 'chest' });
		}
	});
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.generation === 2 && (window.__game as EmberHook).magic.shrineTaken === false);
	await shrine();
	const second = (await grants()).at(-1)!;
	expect(second).toMatchObject({ source: 'shrine', stack: 2 });
	expect((await game(page, (g) => g.magic.stacks))[second.itemId as string]).toBe(2);
});

test('an Ember burn leaves a scorch the next heir still finds', async ({ page }) => {
	await bootGame(page, 'ember-scorch', 'renderer=none');
	await openEmberChest(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	await place(page, -5, 0);
	await page.keyboard.press('KeyQ');
	await page.waitForFunction(() => window.__game!.events.includes('spell:attack'));
	const scorches = () => game(page, (g) => g.kingdom.rooms['pot-corridor']!.scuffs.filter((s) => s.kind === 'scorch' && s.generation === 1).length);
	await page.waitForFunction(() => (window.__game as EmberHook).kingdom.rooms['pot-corridor']!.scuffs.some((s) => s.kind === 'scorch'));
	const before = await scorches();
	expect(before).toBeGreaterThan(0);

	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.generation === 2);
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=ember-scorch&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true);
	expect(await scorches()).toBe(before);
});
