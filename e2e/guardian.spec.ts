import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

interface GuardianInfo {
	guardianId: string;
	form: 'old-stag' | 'fawn';
	disposition: string;
	state: string;
	health: number | null;
	hittable: boolean;
	x: number;
	z: number;
}

type GuardianHook = GameHook & {
	guardian: GuardianInfo | null;
	seal: { sealId: string; ready: boolean; broken: boolean } | null;
	kingdom: { guardians: Record<string, { spared: number; slain: number; disposition: string; met: number[] }>; seals: Record<string, unknown> };
	awaitingContinue?: number | null;
	emit(type: string, payload: unknown): void;
	ctx: { entities: { player: { teleport(p: object): void } } };
};

/** The parts of the hook these specs read, as plain data. */
const hook = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as GuardianHook;
		return { events: g.events, guardian: g.guardian, seal: g.seal, kingdom: { guardians: g.kingdom.guardians, seals: g.kingdom.seals } };
	});
const guardian = (page: Page) => page.evaluate(() => (window.__game as GuardianHook).guardian);

/** Into the glade; the dev arena hook puts the stag there if the room data has none yet. */
async function enterGlade(page: Page): Promise<GuardianInfo> {
	await page.evaluate(() => {
		const g = window.__game as GuardianHook;
		if (g.currentRoom !== 'guardian-glade') g.do('enterRoom', 'guardian-glade');
		g.do('spawnGuardian', 'old-stag', 0, 0);
	});
	return (await guardian(page))!;
}

/**
 * Swing at it through combat/ until it kneels. Outside an opening its guard
 * turns a blow to a chip (QA H3), so wait for the recovery after its opening
 * charge (or a daze) and land one big blow then.
 */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as GuardianHook;
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				// Hold the heir inside the ring, so a charge's knockback can't shove them out of a door
				// (leaving would spare it), and keep them alive for the rest of the test.
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	expect((await guardian(page))?.state).toBe('kneel');
}

/** Die and continue as the next heir. */
async function nextHeir(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction((n) => window.__game!.generation === n, generation);
	await page.waitForFunction(() => {
		const g = window.__game as GuardianHook;
		if (g.awaitingContinue) g.do('continueRun');
		return g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
	});
}

test('once an earlier heir broke the seal, the spare says nothing about the way to it (#235)', async ({ page }) => {
	await bootGame(page, 'guardian-spare-seal-gone', 'room=guardian-glade&renderer=none');
	await page.evaluate(() =>
		(window.__game!.ctx as { kingdom: { update(f: (k: { seals: Record<string, object> }) => void): void } }).kingdom.update((k) => {
			k.seals['seal-stone'] = { broken: true, generation: 0, heirName: 'Someone', outcome: 'spared' };
		}),
	);
	await enterGlade(page);
	await bringLow(page);
	await page.evaluate(() => window.__game!.do('enterRoom', 'stag-approach'));
	await expect(page.locator('.hud-guardian-outcome')).toHaveText('The Old Stag spared.');
});

test('spared in generation 1, the stag is friendly in generation 2', async ({ page }) => {
	await bootGame(page, 'guardian-spare', 'room=guardian-glade&renderer=none');
	const first = await enterGlade(page);
	expect(first).toMatchObject({ form: 'old-stag', disposition: 'wary', hittable: true });

	await bringLow(page);
	const events = (await hook(page)).events;
	expect(events).toContain('guardian:yielded');
	expect(events).not.toContain('enemy:died');

	// Walk away: leaving the glade while it kneels spares it.
	await page.evaluate(() => window.__game!.do('enterRoom', 'stag-approach'));
	const memory = (await hook(page)).kingdom.guardians['old-stag'];
	expect(memory).toMatchObject({ spared: 1, slain: 0, disposition: 'friendly' });
	// The spare confirms itself in the next room, with the next step (#215).
	await expect(page.locator('.hud-guardian-outcome')).toHaveText('The Old Stag spared. The way to the seal is open.');

	await nextHeir(page, 2);
	const second = await enterGlade(page);
	expect(second).toMatchObject({ form: 'old-stag', disposition: 'friendly', state: 'friendly', hittable: false });
	// It steps aside and never attacks.
	const before = (await hook(page)).events.filter((e) => e === 'enemy:attack').length;
	await page.waitForTimeout(2500);
	expect((await hook(page)).events.filter((e) => e === 'enemy:attack').length).toBe(before);
	expect((await guardian(page))?.x).toBeLessThan(-3);
});

test('while the stag waits, the door the star led to still has its arrow, clear of the words', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'guardian-choice-arrow', 'room=guardian-glade&renderer=none');
	await enterGlade(page);
	await bringLow(page);
	await expect(page.locator('.hud-guardian-yield')).toBeVisible();
	for (const [x, z] of [[5, 0], [0, 4], [0, -4], [-5, 2]] as const) {
		const seen = await page.evaluate(
			async ([x, z]) => {
				const g = window.__game as GuardianHook & { ctx: { scene: { getObjectByName(n: string): { visible: boolean } | undefined }; camera: object } };
				g.emit('goal:point', { target: { doorId: 'south' } });
				g.ctx.entities.player.teleport({ x, y: 0, z });
				// Long enough for the camera to settle and the boxes to be read again.
				g.step(120);
				for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
				return { state: g.guardian?.state, star: (g as unknown as { world: { pointer: object | null } }).world.pointer, arrow: g.ctx.scene.getObjectByName('exit-pin:south')?.visible };
			},
			[x, z] as const,
		);
		expect(seen, `heir at ${x}, ${z}`).toEqual({ state: 'kneel', star: null, arrow: true });
	}
});

test('slain in generation 1, its fawn guards the glade in generation 2', async ({ page }) => {
	await bootGame(page, 'guardian-slay', 'room=guardian-glade&renderer=none');
	await enterGlade(page);
	await bringLow(page);
	// The deliberate strike, once the grace has passed.
	await page.waitForFunction(() => (window.__game as GuardianHook).guardian?.hittable === true);
	await page.evaluate(() => {
		const g = window.__game as GuardianHook;
		const { x, z } = g.guardian!;
		g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 1, knockback: 6 });
	});
	expect((await guardian(page))?.state).toBe('fallen');
	expect((await hook(page)).events).toContain('enemy:died');
	expect((await hook(page)).kingdom.guardians['old-stag']).toMatchObject({ slain: 1, disposition: 'hostile' });

	await nextHeir(page, 2);
	const fawn = await enterGlade(page);
	expect(fawn).toMatchObject({ form: 'fawn', disposition: 'hostile', hittable: true });
	await page.waitForFunction(() => (window.__game as GuardianHook).events.includes('enemy:telegraph'));
});

test('breaking the seal writes kingdom.seals and survives a reload', async ({ page }) => {
	await bootGame(page, 'guardian-seal', 'room=guardian-glade&renderer=none');
	await enterGlade(page);
	await bringLow(page);

	await page.evaluate(() => {
		const g = window.__game as GuardianHook;
		g.do('enterRoom', 'seal-stone');
		g.do('placeSeal', 'seal-stone', 0, -2);
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
	});
	expect((await hook(page)).seal).toEqual({ sealId: 'seal-stone', ready: true, broken: false, way: { run: 0, glow: 0 } });
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => (window.__game as GuardianHook).events.includes('seal:broken'));
	const seal = (await hook(page)).kingdom.seals['seal-stone'];
	expect(seal).toMatchObject({ broken: true, generation: 1, outcome: 'spared' });

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=guardian-seal&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	expect((await hook(page)).kingdom.seals['seal-stone']).toEqual(seal);
	expect((await hook(page)).kingdom.guardians['old-stag']?.disposition).toBe('friendly');
});

/** Resolve the guardian, then stand at the seal and break it. */
async function breakSeal(page: Page): Promise<void> {
	await enterGlade(page);
	await bringLow(page);
	await page.evaluate(() => {
		const g = window.__game as GuardianHook;
		g.do('enterRoom', 'seal-stone');
		g.do('placeSeal', 'seal-stone', 0, -2);
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
	});
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => (window.__game as GuardianHook).events.includes('cinematic:started'));
}

/** Whether the heir is the player's: false while a cinematic holds them. */
const controllable = (page: Page) =>
	page.evaluate(() => {
		const p = (window.__game as unknown as { player: { controllable: boolean; cinematic: string | null } }).player;
		return p.controllable && p.cinematic === null;
	});

test('the seal-break cinematic plays through and hands control back', async ({ page }) => {
	await bootGame(page, 'guardian-cine', 'room=guardian-glade&renderer=none');
	await breakSeal(page);
	const events = (await hook(page)).events;
	expect(events.indexOf('seal:broken')).toBeLessThan(events.indexOf('cinematic:started'));
	expect(await controllable(page)).toBe(false);
	await page.waitForFunction(() => (window.__game as GuardianHook).events.includes('cinematic:ended'));
	expect(await controllable(page)).toBe(true);
	expect(await page.evaluate(() => (window.__game as unknown as { sealShow: unknown }).sealShow)).toBeNull();
	// The beat after it: a caption with the next step (#215).
	await expect(page.locator('.hud-captions')).toContainText('The lit waystone leads home.');
});

test('the seal-break cinematic can be skipped after 2 s, not before', async ({ page }) => {
	await bootGame(page, 'guardian-cine-skip', 'room=guardian-glade&renderer=none');
	await breakSeal(page);
	// Too early: the break itself always lands. (Pause never skips; it opens the menu.)
	await page.keyboard.press('KeyJ');
	await page.waitForTimeout(300);
	expect((await hook(page)).events).not.toContain('cinematic:ended');
	await page.waitForFunction(() => ((window.__game as unknown as { sealShow: { ms: number } | null }).sealShow?.ms ?? 0) >= 2100);
	await page.keyboard.press('KeyJ');
	// The return eases back in 0.7 s, well short of the 7.9 s shot.
	await page.waitForFunction(() => (window.__game as GuardianHook).events.includes('cinematic:ended'), undefined, { timeout: 2_000 });
	expect(await controllable(page)).toBe(true);
});
