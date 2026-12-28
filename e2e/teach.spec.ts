import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';

type Teach = { mode: string; text: string | null; tried: string[] };
type TeachHook = {
	hud: { teach: Teach; interact: string | null };
	menuTab: string | null;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		run: { pouch: number };
		bus: { emit(type: string, payload: unknown): void };
		entities: { player: { teleport(p: object): void } };
		input: { held(action: string): boolean };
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
		for (const key of ['KeyJ', 'Space']) await page.keyboard.press(key);
		await expect.poll(async () => (await teach(page)).tried).toEqual(['move', 'attack', 'dash']);
		// The tick comes with the press, which can be a frame before the dash. A dash still to come would carry the heir off the bank.
		await expect.poll(() => page.evaluate(() => window.__game!.events)).toContain('player:dash-ended');
		// Use counts once it reaches something: the bank box (#449).
		await game(page, (g) => g.ctx.entities.player.teleport({ x: -5.4, y: 0, z: -2.2 }));
		await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Bank coins');
		await page.keyboard.press('KeyE');
		// All four tried: the panel lingers a moment, then goes.
		await expect.poll(async () => (await teach(page)).mode, { timeout: 10_000 }).toBe('none');
		await expect(page.locator('#hud-teach')).toBeHidden();
	});

	test('the panel leaves a kneeling guardian the picture until the choice is made (#791)', async ({ page }) => {
		await bootGame(page, 'teach-kneel', 'renderer=none');
		const panel = page.locator('#hud-teach');
		await expect(panel).toBeVisible();
		const tell = (type: string, more: object = {}) =>
			page.evaluate(([type, more]) => {
				const { ctx } = window.__game as unknown as { ctx: { bus: { emit(type: string, payload: unknown): void }; entities: { currentRoomId: string } } };
				ctx.bus.emit(type, { guardianId: 'old-stag', roomId: ctx.entities.currentRoomId, position: { x: 0, y: 0, z: -6 }, ...more });
			}, [type, more] as const);
		await tell('guardian:encountered', { disposition: 'neutral' });
		await expect(page.locator('.hud-guardian')).toBeVisible();
		await expect(panel).toBeVisible();
		await tell('guardian:yielded');
		await expect(panel).toBeHidden();
		// The heir is still playing: walking up to it is a step tried.
		await page.keyboard.down('KeyD');
		await expect.poll(async () => (await teach(page)).tried).toEqual(['move']);
		await page.keyboard.up('KeyD');
		await expect(panel).toBeHidden();
		await tell('guardian:resolved', { outcome: 'spared' });
		await expect(panel).toBeVisible();
		await expect(panel.locator('[data-step="move"]')).toHaveAttribute('data-done', 'true');
	});

	test('a later heir is not taught again, even after a reload', async ({ page }) => {
		await bootGame(page, 'teach-later', 'renderer=none');
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await page.waitForFunction(() => window.__game!.generation === 2);
		await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=teach-later');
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

	test('an heir who inherited the spell is not told they found it (#417)', async ({ page }) => {
		await bootGame(page, 'teach-inherited', 'renderer=none');
		await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'cast' });
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await page.waitForFunction(() => window.__game!.generation === 2);
		// A fresh page load: the Cast line has not shown on this one.
		await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=teach-inherited');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && window.__game.generation === 2);
		await page.waitForFunction(() => window.__game!.events.includes('run:started'));
		await expect(page.locator('.hud-spell')).toHaveAttribute('data-spell', 'ember');
		// The inherited chest, then a chest with no spell in it: neither is Ember being found.
		const grants = [
			{ itemId: 'founders-gauntlets', source: 'inherited-chest', name: "Founder's gauntlets" },
			{ itemId: 'iron-ring', source: 'chest', name: 'Iron ring' },
		];
		for (const { itemId, source, name } of grants) {
			await page.evaluate((grant) => (window.__game as unknown as TeachHook).ctx.bus.emit('item:granted', grant), { itemId, source });
			// The gauntlets are news to the first heir only (#634).
			if (source === 'inherited-chest') await expect(page.locator('.hud-item')).toBeHidden();
			else await expect(page.locator('.hud-item')).toContainText(name);
			expect((await teach(page)).mode).toBe('none');
		}
	});

	test('the pause footer shows keyboard controls to a keyboard player, and arrows switch tabs', async ({ page }) => {
		await bootGame(page, 'teach-pause', 'renderer=none');
		await page.keyboard.press('Escape');
		await expect.poll(() => game(page, (g) => g.menuTab)).toBe('settings');
		const lines = await page.$$eval('.ana-foot-control', (els) =>
			els.map((e) => [...e.querySelectorAll('kbd')].map((k) => k.textContent).join(' ') + ': ' + e.lastChild!.textContent),
		);
		expect(lines).toEqual(['W A S D: Move', 'J Left click: Attack', 'Space Right click: Dash', 'E: Interact', 'Q Middle click: Cast', 'M: Map', 'Esc: Pause']);
		await expect(page.locator('#pause-controls')).toContainText('cursor');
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
		// Floats live 1.3 s of real time, which a loaded runner can spend before a poll: record them as they appear.
		await page.evaluate(() => {
			const seen: string[] = ((window as unknown as { floatsSeen: string[] }).floatsSeen = []);
			new MutationObserver((records) => {
				for (const r of records) for (const n of r.addedNodes) seen.push(n.textContent ?? '');
			}).observe(document.querySelector('.loot-float')!, { childList: true });
		});
		const floats = () => page.evaluate(() => (window as unknown as { floatsSeen: string[] }).floatsSeen);
		await page.keyboard.press('KeyE');
		await expect.poll(floats).toEqual(['No coins to bank']);
		expect(await game(page, (g) => g.bus.log.some((e) => e.type === 'loot:banked'))).toBe(false);
		await game(page, (g) => (g.ctx.run.pouch = 6));
		// Input reads keys once a frame: a second tap before the frame that sees the first one let go is the same hold, not a press.
		await page.waitForFunction(() => !(window.__game as unknown as TeachHook).ctx.input.held('interact'));
		await page.keyboard.press('KeyE');
		await expect.poll(floats).toEqual(['No coins to bank', '+6 banked']);
	});
});
