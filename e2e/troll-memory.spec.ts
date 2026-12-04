import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

// The troll's memory, talk, toll and gift (#278) in the real ruined-bridge.

interface LogEntry {
	type: string;
	payload: Record<string, unknown>;
}

type Hook = GameHook & {
	guardian: { state: string; disposition: string; x: number; z: number } | null;
	toll: { coins: number; open: boolean; pending: string | null; gifting: boolean } | null;
	hud: { interact: string | null; item: string | null };
	kingdom: { guardians: Record<string, Record<string, unknown>> };
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: { player: { teleport(p: object): void } };
		bus: { log: LogEntry[]; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: { update(fn: (s: { guardians: Record<string, unknown>; generation: number }) => void): void };
	};
};

/** The south bank beside the toll post (-3.6, 11.9): in the post's reach, out of the troll's talk reach. */
const AT_POST = { x: -3, y: 0, z: 12.6 };

const types = (page: Page) => page.evaluate(() => (window.__game as Hook).ctx.bus.log.map((e) => e.type));
const cues = (page: Page) => page.evaluate(() => (window.__game as Hook).ctx.bus.log.filter((e) => e.type === 'fx:sound').map((e) => e.payload.cue as string));

/**
 * The real ruined-bridge, with a pouch. loot/ answers `pouch:spend` (#279); until that
 * lands on this branch, a stand-in answers any request loot/ left unanswered, by the
 * same contract: spend from the pouch, or refuse a short one.
 */
async function atBridge(page: Page, kingdom: string, pouch: number, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=ruined-bridge&${query}`);
	await page.evaluate((coins) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = coins;
		g.ctx.bus.on('pouch:spend', (p) =>
			queueMicrotask(() => {
				if (g.ctx.bus.log.some((e) => (e.type === 'pouch:spent' || e.type === 'pouch:refused') && e.payload.requestId === p.requestId)) return;
				const short = g.ctx.run.pouch < (p.coins as number);
				if (!short) g.ctx.run.pouch -= p.coins as number;
				g.emit(short ? 'pouch:refused' : 'pouch:spent', { ...p, pouch: g.ctx.run.pouch });
			}),
		);
	}, pouch);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
}

async function press(page: Page, action: 'interact' | 'attack'): Promise<void> {
	await page.evaluate((a) => {
		const g = window.__game as Hook;
		g.press(a);
		g.step(2);
		g.press(a, false);
		g.step(2);
	}, action);
}

/** Bring it to sit through combat/: a big blow whenever its club is stuck or it recovers from a throw. */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('setSettings', { damageTaken: 0 });
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z + 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
}

test('the toll pays on interact only: attacking beside the post never pays or starts talk', async ({ page }) => {
	await atBridge(page, 'troll-toll', 45);
	await page.evaluate((p) => (window.__game as Hook).ctx.entities.player.teleport(p), AT_POST);
	await page.evaluate(() => (window.__game as Hook).step(2));
	expect(await page.evaluate(() => (window.__game as Hook).hud.interact)).toContain('Pay 30');

	for (let i = 0; i < 3; i++) await press(page, 'attack');
	let seen = await types(page);
	expect(seen).toContain('player:attack');
	expect(seen).not.toContain('pouch:spend');
	expect(seen).not.toContain('npc:talked');
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).toBe('guard');

	await press(page, 'interact');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	seen = await types(page);
	expect(seen.filter((t) => t === 'pouch:spend')).toHaveLength(1);
	expect(seen.indexOf('guardian:toll')).toBeLessThan(seen.indexOf('guardian:resolved'));
	expect(seen).toContain('npc:talked');
	expect(await cues(page)).toContain('toll-coins');
	expect(await page.evaluate(() => (window.__game as Hook).kingdom.guardians.troll)).toMatchObject({ paid: 1, lastOutcome: 'paid' });
	await expect(page.locator('.hud-guardian-outcome')).toHaveText(/^Old Tollan takes the toll and steps aside\./);
	// Paid: the deck is free to cross, and the post is done for this heir.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 2 });
		g.step(120);
	});
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).toBe('friendly');
	expect(await page.evaluate(() => (window.__game as Hook).toll?.open)).toBe(false);
});

test('a short pouch pays nothing and the post stays open', async ({ page }) => {
	await atBridge(page, 'troll-short', 12);
	await page.evaluate((p) => (window.__game as Hook).ctx.entities.player.teleport(p), AT_POST);
	await press(page, 'interact');
	await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'pouch:refused'));
	const seen = await types(page);
	expect(seen).not.toContain('guardian:resolved');
	expect(seen).toContain('npc:talked');
	expect(await page.evaluate(() => (window.__game as Hook).ctx.run.pouch)).toBe(12);
	expect(await page.evaluate(() => (window.__game as Hook).toll?.open)).toBe(true);
});

test('sparing confirms at once, on the step off the deck', async ({ page }) => {
	await atBridge(page, 'troll-spared', 0);
	await bringLow(page);
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).toBe('kneel');
	// One step off the deck's south end, and the same step answers.
	const at = await page.evaluate(() => {
		const g = window.__game as Hook;
		const from = g.ctx.bus.log.length;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(1);
		return g.ctx.bus.log.slice(from).map((e) => (e.type === 'fx:sound' ? `fx:sound:${e.payload.cue as string}` : e.type));
	});
	expect(at).toEqual(expect.arrayContaining(['guardian:resolved', 'npc:talked', 'fx:sound:troll-laugh']));
	await expect(page.locator('.hud-guardian-outcome')).toHaveText(/^Old Tollan spared\./);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
});

test('after a spare and a heir let past, the next heir gets the bridge iron once', async ({ page }) => {
	await bootGame(page, 'troll-gift', 'room=village&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.kingdom.update((s) => {
			s.guardians.troll = { met: [1, 2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'passed', disposition: 'friendly', deeds: [] };
		});
		g.do('enterRoom', 'ruined-bridge');
	});
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	expect(await page.evaluate(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'item:granted'))).toBe(false);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 2, y: 0, z: z + 2 });
		// The iron is theirs when it lands, 2.5 s into the hand-over (#285; seal-gift.spec.ts covers the moment).
		g.step(170);
	});
	const grants = () => page.evaluate(() => (window.__game as Hook).ctx.bus.log.filter((e) => e.type === 'item:granted').map((e) => e.payload));
	expect(await grants()).toEqual([expect.objectContaining({ itemId: 'bridge-iron', source: 'gift' })]);
	const seen = await types(page);
	expect(seen).toContain('cinematic:started');
	expect(await page.evaluate(() => (window.__game as Hook).kingdom.guardians.troll)).toMatchObject({ gifted: true });
	await expect(page.locator('.hud-item')).toContainText('Bridge iron');
	// Back again: no second gift.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('enterRoom', 'bridge-foot');
		g.do('enterRoom', 'ruined-bridge');
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 2, y: 0, z: z + 2 });
		g.step(60);
	});
	expect(await grants()).toHaveLength(1);
});

// #373: the run's deeds were held in memory only, so a reload before the heir fell lost the toll from the note and the bridge.
test('a toll paid before a reload still mends the bridge and is told in the next heir\'s note', async ({ page }) => {
	type Deeds = Record<string, { smashed: number; guardian: string | null } | undefined>;
	const deeds = () => page.evaluate(() => (window.__game as unknown as { deeds: Deeds }).deeds);
	// The whole pouch goes on the toll, so loot/ has nothing to save on the way out.
	await atBridge(page, 'troll-reload', 30);
	await page.evaluate((p) => (window.__game as Hook).ctx.entities.player.teleport(p), AT_POST);
	await press(page, 'interact');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	// A smash saves nothing by itself: leaving the page has to. A wall drops no coin, so loot/ doesn't save here either.
	await page.evaluate(() => (window.__game as Hook).emit('wall:broken', { id: 'wall', roomId: 'ruined-bridge', position: { x: 0, y: 0, z: 0 } }));
	expect((await deeds())['ruined-bridge']).toMatchObject({ smashed: 1, guardian: 'paid' });

	// The reload: back in through the save, since ?fresh would wipe it.
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=troll-reload&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	expect(await page.evaluate(() => window.__game!.generation)).toBe(1);
	const kept = await deeds();
	expect(kept['ruined-bridge']).toMatchObject({ smashed: 1, guardian: 'paid' });
	expect(kept['bridge-foot']).toMatchObject({ guardian: 'paid' });

	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2, undefined, { timeout: 10_000 });
	const after = await page.evaluate(() => {
		const { rooms, inheritedChest } = (window.__game as unknown as { kingdom: { rooms: Record<string, { stateId: string }>; inheritedChest: { note: { text: string } } } }).kingdom;
		return { bridge: rooms['ruined-bridge']?.stateId, foot: rooms['bridge-foot']?.stateId, note: inheritedChest.note.text };
	});
	expect(after).toMatchObject({ bridge: 'mended', foot: 'garden' });
	expect(after.note).toContain("I paid the troll's toll. It has mended the bridge since.");
	// The next heir starts with none of it.
	expect((await deeds())['ruined-bridge']?.guardian ?? null).toBeNull();
});

/** PR media: `PR_MEDIA=1 npx playwright test troll-memory -g media` shoots the toll, the spare and the gift. */
test('media: the toll post, paying, the spare and the gift', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await atBridge(page, 'troll-media', 45, '');
	await page.evaluate(() => (window.__game as Hook).do('setSettings', { damageTaken: 0 }));
	await page.evaluate((p) => (window.__game as Hook).ctx.entities.player.teleport(p), AT_POST);
	await page.waitForTimeout(1200);
	await page.screenshot({ path: 'docs/pr-media/278/toll-post.png' });
	await press(page, 'interact');
	await page.waitForTimeout(1500);
	await page.screenshot({ path: 'docs/pr-media/278/toll-paid.png' });

	// The next heir: the troll remembers the toll and guards again. Bring it low, step off, and it answers at once.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.kingdom.update((s) => void (s.generation += 1));
		g.do('enterRoom', 'ruined-bridge');
	});
	await bringLow(page);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(1);
	});
	await page.waitForTimeout(700);
	await page.screenshot({ path: 'docs/pr-media/278/spared.png' });

	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.kingdom.update((s) => {
			s.generation += 1;
			s.guardians.troll = { met: [1, 2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'passed', disposition: 'friendly', deeds: [] };
		});
		g.do('enterRoom', 'ruined-bridge');
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11 });
	});
	await page.waitForTimeout(1200);
	await page.screenshot({ path: 'docs/pr-media/278/gift-before.png' });
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 0, y: 0, z: 8 }));
	await page.waitForTimeout(1400);
	await page.screenshot({ path: 'docs/pr-media/278/gift.png' });
});
