import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

type Logged = { type: string; payload: Record<string, unknown> };
type ItemsHook = GameHook & {
	player: { dashing: boolean; dashCharges: { left: number; max: number } };
	magic: { stacks: Record<string, number>; mods: { revealRadius: number; healOnClear: number; spell: { bounces?: number } | null } };
	reveal: { radius: number; lit: string[] };
	ctx: {
		bus: { log: Logged[]; emit(type: string, payload: unknown): void };
		entities: {
			player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } };
			damageables: { get(id: string): { position(): { x: number; y: number; z: number } } | undefined };
		};
	};
};
const game = <T>(page: Page, fn: (g: ItemsHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** Hand the family items the way magic/ records any grant. */
async function grant(page: Page, ...items: string[]): Promise<void> {
	await page.evaluate((ids) => {
		const g = window.__game as ItemsHook;
		for (const itemId of ids) g.ctx.bus.emit('item:granted', { itemId, source: 'shrine' });
	}, items);
}

/** otter-holt with its own spawns cleared, the heir at (x, z) facing +x. */
async function otterHolt(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(
		([px, pz]) => {
			const g = window.__game as ItemsHook;
			g.do('enterRoom', 'otter-holt');
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.ctx.entities.player.facing.set(1, 0, 0);
		},
		[x, z] as const,
	);
}

/** Press dash, then press it again the step the dash ends. Steps from that end to the next dash starting, or -1. */
function secondDashGap(page: Page) {
	return game(page, (g) => {
		const dashes = () => g.events.filter((e) => e === 'player:dash').length;
		const tap = () => {
			g.press('dash', true);
			g.step(1);
			g.press('dash', false);
		};
		g.move(1, 0);
		tap();
		const first = dashes();
		for (let i = 0; i < 60 && g.player.dashing; i++) g.step(1);
		const leftAfterFirst = g.player.dashCharges.left;
		tap();
		let gap = 0;
		while (dashes() === first && gap < 60) {
			g.step(1);
			gap++;
		}
		g.move(0, 0);
		return { gap: dashes() > first ? gap : -1, leftAfterFirst, dashes: dashes() - first + 1 };
	});
}

test('the kingfisher feather gives a second dash straight off the first, before the cooldown', async ({ page }) => {
	await bootGame(page, 'items-dash', 'renderer=none');
	await otterHolt(page, 3, 3);
	const plain = await secondDashGap(page);
	expect(plain.leftAfterFirst).toBe(0);
	// No feather: the second press waits out the cooldown.
	expect(plain.gap).toBeGreaterThan(4);

	await grant(page, 'kingfisher-feather');
	await otterHolt(page, 3, 3);
	expect(await game(page, (g) => g.player.dashCharges)).toEqual({ left: 2, max: 2 });
	const feather = await secondDashGap(page);
	expect(feather.leftAfterFirst).toBe(1);
	expect(feather.dashes).toBe(2);
	expect(feather.gap).toBeLessThanOrEqual(1);
	expect(await game(page, (g) => g.player.dashCharges.left)).toBe(0);
});

test('with the skipping stone an Ember bolt skips from its first foe to a second', async ({ page }) => {
	await bootGame(page, 'items-skip', 'renderer=none');
	await grant(page, 'ember-charm', 'skipping-stone');
	expect(await game(page, (g) => g.magic.mods.spell?.bounces)).toBe(1);
	await otterHolt(page, -7, 2);
	const result = await game(page, (g) => {
		const first = g.do('spawnEnemy', 'rusher', -4, 2) as string;
		const second = g.do('spawnEnemy', 'rusher', -4, 5) as string;
		const from = g.ctx.bus.log.length;
		g.ctx.entities.player.facing.set(1, 0, 0);
		g.press('cast', true);
		g.step(1);
		g.press('cast', false);
		g.step(60);
		const log = g.ctx.bus.log.slice(from);
		const bursts = log.filter((e) => e.type === 'spell:attack').map((e) => e.payload.id as string);
		const hit = log.filter((e) => e.type === 'combat:hit' && String(e.payload.attackerId).startsWith('ember#')).map((e) => e.payload.targetId as string);
		return { first, second, bursts, hit };
	});
	expect(result.bursts).toHaveLength(2);
	expect(new Set(result.bursts).size).toBe(1);
	expect(result.hit).toContain(result.first);
	expect(result.hit).toContain(result.second);
});

test('the lantern moth glints a hidden chest through its wall, only within 6 m', async ({ page }) => {
	await bootGame(page, 'items-reveal');
	// moth-chest sits behind holt-wall-w at (-6, -6.9).
	await otterHolt(page, -6, 3);
	await page.evaluate(() => window.__game!.step(2));
	await page.waitForTimeout(100);
	expect(await game(page, (g) => g.reveal)).toEqual({ radius: 0, lit: [] });

	await grant(page, 'lantern-moth');
	await page.waitForFunction(() => (window.__game as ItemsHook).reveal.radius === 6);
	await page.waitForTimeout(100);
	// 9.9 m off: too far.
	expect(await game(page, (g) => g.reveal.lit)).toEqual([]);
	await otterHolt(page, -6, -1.5);
	await page.waitForFunction(() => (window.__game as ItemsHook).reveal.lit.includes('moth-chest'));
	expect(await game(page, (g) => g.reveal.lit)).toEqual(['moth-chest']);
});

test('the willow band gives back a quarter heart once the room\'s foes are all down', async ({ page }) => {
	await bootGame(page, 'items-heal', 'renderer=none');
	await grant(page, 'willow-band');
	await otterHolt(page, 6, 3);
	const result = await game(page, (g) => {
		g.do('damagePlayer', 1);
		const before = g.hearts.hearts;
		const ids = [g.do('spawnEnemy', 'rusher', 3, -2) as string, g.do('spawnEnemy', 'rusher', 3, 1) as string];
		const healed: number[] = [];
		const kill = (id: string) => {
			const p = g.ctx.entities.damageables.get(id)!.position();
			g.ctx.bus.emit('player:attack', { origin: p, direction: { x: 1, y: 0, z: 0 }, radius: 0.3, damage: 99, knockback: 0 });
			healed.push(g.hearts.hearts);
		};
		kill(ids[0]!);
		kill(ids[1]!);
		return { before, healed, requests: g.ctx.bus.log.filter((e) => e.type === 'heal:request').map((e) => e.payload) };
	});
	expect(result.before).toBe(2);
	// Nothing for the first; a quarter heart for the last.
	expect(result.healed).toEqual([2, 2.25]);
	expect(result.requests).toEqual([{ amount: 0.25, sourceId: 'willow-band' }]);
});

for (const path of ['spare', 'slay'] as const) {
	test(`the willow band heals at the Old Stag's yield, once, when the heir goes on to ${path} it (#322)`, async ({ page }) => {
		await bootGame(page, `items-yield-${path}`, 'room=guardian-glade&renderer=none');
		await grant(page, 'willow-band');
		type YieldHook = ItemsHook & { guardian: { state: string; hittable: boolean; x: number; z: number } | null };
		const requests = () => game(page, (g) => g.ctx.bus.log.filter((e) => e.type === 'heal:request').map((e) => e.payload));
		const strike = (damage: number) =>
			page.evaluate((amount) => {
				const g = window.__game as YieldHook;
				const { x, z } = g.guardian!;
				g.ctx.bus.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: amount, knockback: 6 });
			}, damage);
		await page.evaluate(() => {
			const g = window.__game as YieldHook;
			if (g.currentRoom !== 'guardian-glade') g.do('enterRoom', 'guardian-glade');
			g.do('spawnGuardian', 'old-stag', 0, 0);
		});
		// Its guard turns blows outside an opening, so wait for one (as guardian.spec does).
		for (let i = 0; i < 1200; i++) {
			const state = await page.evaluate(() => (window.__game as YieldHook).guardian?.state);
			if (state === 'kneel') break;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) await strike(100);
			else
				await page.evaluate(() => {
					const g = window.__game as YieldHook;
					g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
					g.do('healPlayer', 3);
					g.step(1);
				});
		}
		expect(await page.evaluate(() => (window.__game as YieldHook).guardian?.state)).toBe('kneel');
		const band = { amount: 0.25, sourceId: 'willow-band' };
		expect(await requests()).toEqual([band]);

		if (path === 'spare') {
			await page.evaluate(() => window.__game!.do('enterRoom', 'stag-approach'));
			expect(await game(page, (g) => g.events.includes('guardian:resolved'))).toBe(true);
		} else {
			await page.waitForFunction(() => (window.__game as unknown as { guardian: { hittable: boolean } | null }).guardian?.hittable === true);
			await strike(1);
			expect(await page.evaluate(() => (window.__game as YieldHook).guardian?.state)).toBe('fallen');
		}
		expect(await requests()).toEqual([band]);
	});
}

/** PR media: `PR_MEDIA=1 npx playwright test items-play -g media` shoots the lantern moth's glint for #280. */
test('media: the lantern moth glint through the holt wall', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'items-media');
	await otterHolt(page, -5, -1.5);
	await page.waitForTimeout(900);
	await page.screenshot({ path: 'docs/pr-media/280/reveal-off.png' });
	await grant(page, 'lantern-moth');
	await page.waitForFunction(() => (window.__game as ItemsHook).reveal.lit.includes('moth-chest'));
	await page.waitForTimeout(900);
	await page.screenshot({ path: 'docs/pr-media/280/reveal-on.png' });
});
