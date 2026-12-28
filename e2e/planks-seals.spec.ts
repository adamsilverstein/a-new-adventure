import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';
import { WAYSTONES } from '../src/systems/world/waystones';

interface WorldDebug {
	room: string;
	doors: { id: string; to: string; blocked: boolean; seal: string | null; sealed: boolean }[];
	planks: string[];
	waystones: string[];
	gaps: { x: number; z: number; w: number; d: number }[];
	falls: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const world = (page: Page) => inGame(page, (g) => g.world as WorldDebug);
const riverDoor = async (page: Page) => (await world(page)).doors.find((d) => d.id === 'river')!;
const waystones = (page: Page) => inGame(page, (g) => g.kingdom.waystones as Record<string, { lit: boolean; generation: number | null }>);

/** Bring the stag low, then stand at the seal and break it (as guardian.spec.ts). */
async function breakSeal(page: Page): Promise<void> {
	await inGame(page, (g) => {
		g.do('spawnGuardian', 'old-stag', 0, 0);
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	await inGame(page, (g) => {
		g.do('enterRoom', 'seal-stone');
		g.do('placeSeal', 'seal-stone', 0, -2);
	});
	expect(await riverDoor(page)).toMatchObject({ seal: 'seal-stone', sealed: true, blocked: true });
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 }));
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game!.events.includes('seal:broken'));
}

/** Stand at a waystone and press E. */
async function useWaystone(page: Page, x: number, z: number): Promise<void> {
	await inGame(page, (g) => g.step(5));
	await page.evaluate(([x, z]) => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x, y: 0, z: z + 1.2 }), [x, z] as const);
	await inGame(page, (g) => g.step(5));
	await page.keyboard.press('KeyE');
}

test('breaking the forest seal opens the river door at once, lights the waystones, and the pair travels both ways', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'planks-seals-waystones', 'room=guardian-glade&renderer=none');
	// In the glade the family has reached the stag, which wakes the way to the ring (#802).
	const ring = { 'village-square': { lit: true, generation: 1 }, 'mushroom-ring': { lit: true, generation: 1 } };
	expect(await waystones(page)).toEqual(ring);
	await breakSeal(page);

	// Unsealed now, not on the next visit; the stones light with the heir's generation.
	const events = await inGame(page, (g) => g.events as string[]);
	expect(events).toContain('door:unsealed');
	expect(events.filter((e) => e === 'waystone:lit')).toHaveLength(3);
	expect(await riverDoor(page)).toMatchObject({ sealed: false, blocked: false });
	expect(await waystones(page)).toEqual({ ...ring, 'seal-stone': { lit: true, generation: 1 } });
	expect((await world(page)).waystones).toEqual(['seal-stone']);

	await page.waitForFunction(() => window.__game!.events.includes('cinematic:ended'));
	await useWaystone(page, -4.6, 3.2);
	await page.waitForFunction(() => window.__game!.currentRoom === 'village');
	expect(await inGame(page, (g) => g.events.includes('waystone:travel'))).toBe(true);
	const there = await inGame(page, (g) => g.playerPosition as { x: number; z: number });
	// Read from WAYSTONES so the spec follows the village stone when it moves (#334, #517).
	const home = WAYSTONES['village-square']!;
	expect(Math.hypot(there.x - home.arrive.x, there.z - home.arrive.z)).toBeLessThan(0.6);

	await useWaystone(page, home.x, home.z);
	await page.waitForFunction(() => window.__game!.currentRoom === 'seal-stone');

	// The river door stays open on the next visit too, and says so again.
	const unsealed = await inGame(page, (g) => g.events.filter((e: string) => e === 'door:unsealed').length);
	expect(unsealed).toBeGreaterThanOrEqual(2);
	expect(await riverDoor(page)).toMatchObject({ sealed: false, blocked: false });
	expect(errors).toEqual([]);
});

test('a seal broken before the waystones existed lights them at the next run start', async ({ page }) => {
	await bootGame(page, 'planks-seals-old-seal', 'renderer=none');
	await inGame(page, (g) => {
		g.ctx.kingdom.update((k: { seals: Record<string, object> }) => (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Someone', outcome: 'spared' }));
		g.ctx.kingdom.save();
	});
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=planks-seals-old-seal&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	expect(await waystones(page)).toEqual({ 'village-square': { lit: true, generation: 1 }, 'seal-stone': { lit: true, generation: 1 } });
});

test('a waystone does nothing until the forest seal breaks', async ({ page }) => {
	await bootGame(page, 'planks-seals-unlit', 'renderer=none');
	expect((await world(page)).waystones).toEqual(['village-square']);
	await inGame(page, (g) => g.emit('waystone:travel', { from: 'village-square', to: 'seal-stone' }));
	const stone = WAYSTONES['village-square']!;
	await useWaystone(page, stone.x, stone.z);
	expect(await inGame(page, (g) => g.currentRoom)).toBe('village');
});

test('a broken plank is a gap for the rest of the visit and whole again next visit', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'planks-seals-plank', 'renderer=none');
	await inGame(page, (g) => g.do('placePlank', 'deck-1', 6, 5, 2, 2));
	expect((await world(page)).planks).toEqual(['deck-1']);
	expect((await world(page)).gaps).toEqual([]);

	// The heir stands on it.
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: 6, y: 0, z: 5 });
		g.step(30);
	});
	expect((await inGame(page, (g) => g.playerPosition)).y).toBeGreaterThan(-0.2);

	// A slam elsewhere, a block that isn't a plank, and another room's plank change nothing.
	await inGame(page, (g) => {
		g.emit('block:break', { roomId: 'village', blockId: 'oak', cause: 'test' });
		g.emit('block:break', { roomId: 'pot-corridor', blockId: 'deck-1', cause: 'test' });
	});
	expect((await world(page)).planks).toEqual(['deck-1']);

	await inGame(page, (g) => g.emit('block:break', { roomId: 'village', blockId: 'deck-1', cause: 'troll-slam' }));
	expect(await inGame(page, (g) => g.events.filter((e: string) => e === 'block:broken').length)).toBe(1);
	const after = await world(page);
	expect(after.planks).toEqual([]);
	expect(after.gaps).toEqual([{ x: 6, z: 5, w: 2, d: 2 }]);
	// It broke under the heir: one fall, back on the lip.
	await inGame(page, (g) => g.step(30));
	expect((await world(page)).falls).toBe(1);
	const lip = await inGame(page, (g) => g.playerPosition as { x: number; z: number });
	expect(Math.abs(lip.x - 6) > 1 || Math.abs(lip.z - 5) > 1).toBe(true);
	// A second request for the same plank is a no-op.
	await inGame(page, (g) => g.emit('block:break', { roomId: 'village', blockId: 'deck-1', cause: 'troll-slam' }));
	expect(await inGame(page, (g) => g.events.filter((e: string) => e === 'block:broken').length)).toBe(1);

	// Next visit it's whole.
	await inGame(page, (g) => {
		g.do('enterRoom', 'pot-corridor');
		g.do('enterRoom', 'village');
	});
	expect((await world(page)).planks).toEqual(['deck-1']);
	expect((await world(page)).gaps).toEqual([]);
	expect(errors).toEqual([]);
});

/** PR screenshots for #274, only when asked: `CAPTURE=1 npx playwright test e2e/planks-seals.spec.ts -g capture`. */
test('capture the sealed door, a waystone lit and a plank breaking', async ({ page }) => {
	test.skip(process.env.CAPTURE !== '1', 'PR media only');
	test.setTimeout(180_000);
	const dir = 'docs/pr-media/274';
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'planks-seals-capture', 'room=guardian-glade');
	const stand = (x: number, z: number) => page.evaluate(([x, z]) => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x, y: 0, z }), [x, z] as const);

	await breakSealForShots(page, async () => {
		await stand(-4.5, -2.5);
		await page.waitForTimeout(1200);
		await page.screenshot({ path: `${dir}/1-river-door-sealed.png` });
	});
	await page.waitForFunction(() => window.__game!.events.includes('cinematic:ended'));
	await stand(-4.5, -2.5);
	await page.waitForTimeout(2500);
	await page.screenshot({ path: `${dir}/2-river-door-open.png` });
	await stand(-2.6, 4.8);
	await page.waitForTimeout(1500);
	await page.screenshot({ path: `${dir}/3-waystone-lit-seal-stone.png` });
	await useWaystone(page, -4.6, 3.2);
	await page.waitForFunction(() => window.__game!.currentRoom === 'village');
	await page.waitForTimeout(1500);
	await page.screenshot({ path: `${dir}/4-waystone-lit-village.png` });

	// A plank laid in the broken lane, floor in its own rectangle, the heir beside it.
	await inGame(page, (g) => {
		g.do('enterRoom', 'dash-gap');
		g.do('placePlank', 'deck-1', 6.5, -1.5, 1.5, 2);
	});
	await stand(8, 0);
	await page.waitForTimeout(1500);
	await page.screenshot({ path: `${dir}/5-plank-whole.png` });
	await inGame(page, (g) => g.emit('block:break', { roomId: 'dash-gap', blockId: 'deck-1', cause: 'troll-slam' }));
	await page.waitForTimeout(1500);
	await page.screenshot({ path: `${dir}/6-plank-gone.png` });
});

/** breakSeal, with a moment before the press to photograph the sealed door. */
async function breakSealForShots(page: Page, before: () => Promise<void>): Promise<void> {
	await inGame(page, (g) => {
		g.do('spawnGuardian', 'old-stag', 0, 0);
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	await inGame(page, (g) => {
		g.do('enterRoom', 'seal-stone');
		g.do('placeSeal', 'seal-stone', 0, -2);
	});
	await before();
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 }));
	await page.waitForTimeout(300);
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game!.events.includes('seal:broken'));
}
