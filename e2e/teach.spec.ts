import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type Teach = { mode: string; text: string | null; tried: string[] };
type TeachHook = {
	hud: { teach: Teach; interact: string | null };
	menuTab: string | null;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		run: { pouch: number };
		bus: { emit(type: string, payload: unknown): void };
		entities: { player: { teleport(p: object): void } };
	};
};
const game = <T>(page: Page, fn: (g: TeachHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const teach = (page: Page) => game(page, (g) => g.hud.teach);

/** #211: the AI playtest had to guess at every control. These are the places the game now says. */
test.describe('teaching the controls', () => {
	test("the first heir sees move, attack, dash and use keys, ticked off as they're tried", async ({ page }) => {
		await bootGame(page, 'teach-first', 'renderer=none');
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'controls', text: 'W A S D Move, J Click Attack, Space Dash, E Use', tried: [] });
		await expect(page.locator('#hud-teach')).toBeVisible();
		await page.keyboard.down('KeyD');
		await expect.poll(async () => (await teach(page)).tried).toEqual(['move']);
		await page.keyboard.up('KeyD');
		for (const key of ['KeyJ', 'Space', 'KeyE']) await page.keyboard.press(key);
		// All four tried: the panel lingers a moment, then goes.
		await expect.poll(async () => (await teach(page)).mode, { timeout: 10_000 }).toBe('none');
		await expect(page.locator('#hud-teach')).toBeHidden();
	});

	test('a later heir is not taught again, even after a reload', async ({ page }) => {
		await bootGame(page, 'teach-later', 'renderer=none');
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await page.waitForFunction(() => window.__game!.generation === 2);
		await page.goto('/?seed=1&skipIntro=1&renderer=none&kingdom=teach-later');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && window.__game.generation === 2);
		await page.waitForFunction(() => window.__game!.events.includes('run:started'));
		expect((await teach(page)).mode).toBe('none');
	});

	test('finding a spell says how to cast it', async ({ page }) => {
		await bootGame(page, 'teach-cast', 'renderer=none');
		await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'cast', text: 'Ember found. Press Q to cast it.' });
		await expect(page.locator('#hud-teach')).toContainText('Press Q to cast it');
	});

	test('the pause footer shows keyboard controls to a keyboard player, and arrows switch tabs', async ({ page }) => {
		await bootGame(page, 'teach-pause', 'renderer=none');
		await page.keyboard.press('Escape');
		await expect.poll(() => game(page, (g) => g.menuTab)).toBe('settings');
		const lines = await page.$$eval('.ana-foot-control', (els) =>
			els.map((e) => [...e.querySelectorAll('kbd')].map((k) => k.textContent).join(' ') + ': ' + e.lastChild!.textContent),
		);
		expect(lines).toEqual(['W A S D: Move', 'J Left click: Attack', 'Space Right click: Dash', 'E: Interact', 'Q Middle click: Cast', 'M: Map', 'Esc: Pause']);
		await expect(page.locator('#pause-controls')).toContainText('A click aims at the cursor');
		await expect(page.locator('#pause-nav')).toHaveText('Arrow keys move and switch tabs, Enter selects, Esc resumes.');
		await expect(page.locator('.ana-menu-foot')).not.toContainText('D-pad');
		// Focus opens on Resume, off the tab row: Right still switches tab.
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => game(page, (g) => g.menuTab)).toBe('family');
		await page.keyboard.press('ArrowLeft');
		await expect.poll(() => game(page, (g) => g.menuTab)).toBe('settings');
	});

	test('the bank box says what it does, even with an empty pouch', async ({ page }) => {
		await bootGame(page, 'teach-bank', 'renderer=none');
		await game(page, (g) => g.ctx.entities.player.teleport({ x: -5.4, y: 0, z: -2.2 }));
		await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Bank coins');
		await expect(page.locator('#hud-interact')).toContainText('Bank coins');
		await page.keyboard.press('KeyE');
		await expect(page.locator('.loot-float', { hasText: 'No coins to bank' })).toHaveCount(1);
		expect(await game(page, (g) => g.bus.log.some((e) => e.type === 'loot:banked'))).toBe(false);
		await game(page, (g) => (g.ctx.run.pouch = 6));
		await page.keyboard.press('KeyE');
		await expect(page.locator('.loot-float', { hasText: '+6 banked' })).toHaveCount(1);
	});
});

/**
 * #211: attack swung at a parked or menu-used mouse. Keys follow the walk once a move key is pressed or the
 * mouse was last used off the field; a click always aims at the cursor. Needs the camera, so a real renderer.
 */
test.describe('attack aim without a mouse', () => {
	type Dir = { x: number; z: number } | null;
	async function placeFacingEast(page: Page): Promise<void> {
		await game(page, (g) => {
			const p = g.ctx.entities.player as unknown as { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } };
			p.teleport({ x: 200, y: 0, z: 200 });
			p.facing.set(1, 0, 0);
			g.bus.log.length = 0;
		});
	}
	const swing = (page: Page): Promise<Dir> =>
		game(page, (g) => (g.bus.log.find((e) => e.type === 'player:attack')?.payload.direction as { x: number; z: number } | undefined) ?? null);
	async function topLeft(page: Page): Promise<void> {
		const box = (await page.locator('canvas').first().boundingBox())!;
		await page.mouse.move(box.x + 10, box.y + 10);
	}

	test('a key attack after clicking Resume swings the way the heir faces, not at the button', async ({ page }) => {
		await bootGame(page, 'aim-resume');
		await topLeft(page);
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Resume' }).click();
		await expect.poll(() => game(page, (g) => g.menuTab)).toBeNull();
		await placeFacingEast(page);
		await page.keyboard.press('KeyJ');
		await expect.poll(() => swing(page)).toMatchObject({ x: 1, z: 0 });
	});

	test('a key attack while walking swings along the walk, even just after the mouse moved', async ({ page }) => {
		await bootGame(page, 'aim-walk');
		await placeFacingEast(page);
		await topLeft(page);
		await page.keyboard.down('KeyD');
		await page.waitForTimeout(150);
		await page.keyboard.press('KeyJ');
		await page.keyboard.up('KeyD');
		await expect.poll(() => swing(page)).toMatchObject({ x: 1, z: 0 });
	});

	test('a key attack just after moving the mouse still aims at it, and a click always does', async ({ page }) => {
		await bootGame(page, 'aim-mouse');
		await placeFacingEast(page);
		await topLeft(page);
		await page.waitForTimeout(100);
		await page.keyboard.press('KeyJ');
		await expect.poll(async () => (await swing(page))?.x ?? 1).toBeLessThan(0);
		// Parked well past the key window: a click still aims up and left.
		await page.waitForTimeout(2500);
		await placeFacingEast(page);
		await page.mouse.down();
		await page.mouse.up();
		await expect.poll(async () => (await swing(page))?.x ?? 1).toBeLessThan(0);
		expect((await swing(page))!.z).toBeLessThan(0);
	});
});
