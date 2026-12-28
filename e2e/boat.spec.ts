import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** Minnow's boat (#724) in the real game. */
interface Hook {
	currentRoom: string;
	cinematic: string | null;
	events: string[];
	hud: { interact: string | null };
	heirVisual: { clip: string; played: string[] };
	ctx: {
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, object>; relics: object[] }) => void): void };
		entities: { player: { position: { x: number; z: number }; teleport(p: object): void } };
	};
	do(action: string, ...args: unknown[]): unknown;
	step(n?: number): void;
}
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** The game's loop catches what a step throws and logs it, so errors are read from the console too. */
function watch(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
	return errors;
}

/** The second heir at the willow gate, by the boat. */
const byTheBoat = async (page: Page, enemies = false) => {
	await game(page, (g) => {
		g.ctx.kingdom.update((s) => {
			s.generation = 2;
			s.rooms['fishers-hut'] = { stateId: 'base', changedInGeneration: 0, visited: true, firstVisitedIn: 1, cleared: [], scuffs: [] };
		});
		g.do('setSettings', { damageTaken: 0 });
		g.do('enterRoom', 'willow-gate');
	});
	if (!enemies) await game(page, (g) => void g.do('clearEnemies'));
	await game(page, (g) => g.ctx.entities.player.teleport({ x: 1.6, y: 0, z: -1.4 }));
};

test('Use rows the heir from the willow gate to the hut and back', async ({ page }) => {
	const errors = watch(page);
	await bootGame(page, 'boat', 'renderer=none');
	await byTheBoat(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the hut');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
	// The oars in hand, and nothing over the picture but a menu.
	await expect.poll(() => game(page, (g) => g.heirVisual.clip)).toBe('row');
	await expect(page.locator('.hud-hearts')).toBeHidden();
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('fishers-hut');
	await expect.poll(() => game(page, (g) => g.heirVisual.clip)).toBe('idle');
	const there = await game(page, (g) => ({ z: g.ctx.entities.player.position.z, cinematic: g.cinematic }));
	expect(there).toMatchObject({ cinematic: null });
	expect(there.z).toBeCloseTo(5, 0);

	await game(page, (g) => g.ctx.entities.player.teleport({ x: 1.6, y: 0, z: 4.6 }));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the gate');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('willow-gate');
	expect(errors).toEqual([]);
});

test('while an enemy keeps the boat its words stay up, dimmed, and a press rows nobody', async ({ page }) => {
	const errors = watch(page);
	await bootGame(page, 'boat-waits', 'renderer=none');
	await byTheBoat(page, true);
	const prompt = page.locator('#hud-interact');
	await expect(prompt).toHaveAttribute('data-waits', 'true');
	await expect(prompt).toBeVisible();
	await expect(prompt).toContainText('Row to the hut');
	await page.keyboard.press('KeyE');
	await page.waitForTimeout(400);
	expect(await game(page, (g) => g.cinematic)).toBeNull();

	await game(page, (g) => {
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 1.6, y: 0, z: -1.4 });
	});
	await expect(prompt).toHaveAttribute('data-waits', 'false');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
	expect(errors).toEqual([]);
});

for (const [key, does] of [['Space', 'dash'], ['KeyJ', 'attack']] as const)
	test(`${key} skips the row, and the heir stands still where they land, no ${does}`, async ({ page }) => {
		const errors = watch(page);
		await bootGame(page, `boat-skip-${does}`, 'renderer=none');
		await byTheBoat(page);
		await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the hut');
		await page.keyboard.press('KeyE');
		await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
		expect(await game(page, (g) => g.events.includes('cinematic:skipped'))).toBe(false);
		await page.waitForTimeout(350);
		await page.keyboard.press(key);
		await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('fishers-hut');
		// Long enough for a dash or a swing to show.
		await page.waitForTimeout(600);
		const there = await game(page, (g) => ({ at: g.ctx.entities.player.position, events: g.events, played: g.heirVisual.played, cinematic: g.cinematic }));
		expect(there.events).toContain('cinematic:skipped');
		expect(there.played).not.toContain(does);
		expect(there.cinematic).toBeNull();
		expect(there.at.x).toBeCloseTo(1.8, 1);
		expect(there.at.z).toBeCloseTo(5, 1);
		expect(errors).toEqual([]);
	});

test.describe('on a phone', () => {
	test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

	test('the buttons are out of the picture on the way, and a tap anywhere still skips it', async ({ page }) => {
		const errors = watch(page);
		await bootGame(page, 'boat-touch', 'renderer=none');
		await byTheBoat(page);
		await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the hut');
		const attack = page.locator('.touch-button[data-action="attack"]');
		await expect(attack).toBeVisible();
		await page.locator('.touch-button[data-action="interact"]').tap();
		await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
		await expect(attack).toBeHidden();
		await page.waitForTimeout(350);
		await page.touchscreen.tap(740, 330);
		await expect.poll(() => game(page, (g) => g.events.includes('cinematic:skipped'))).toBe(true);
		await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('fishers-hut');
		await expect(page.locator('.hud-hearts')).toBeVisible();
		await expect(attack).toBeVisible();
		expect(errors).toEqual([]);
	});
});
