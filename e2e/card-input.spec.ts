import { expect, test, type Page } from '@playwright/test';
import { gotoGame } from './game';

/**
 * #479: presses made while a generation card is up used to reach the heir behind it. J and Space (pad X) swung and
 * dashed unseen, and the first-run panel opened with Attack and Dash already ticked off.
 */
type Hook = {
	ready: boolean;
	events: string[];
	currentRoom: string | null;
	playerPosition: { x: number; z: number } | null;
	hud: { card: boolean; teach: { mode: string; tried: string[] } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const acted = (page: Page) => game(page, (g) => g.events.filter((e) => ['player:attack', 'player:dash', 'player:interact'].includes(e)));

/** A fresh kingdom on its first card, with the controls panel waiting under it. */
async function bootOnCard(page: Page, kingdom: string): Promise<void> {
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && (window.__game as unknown as Hook).hud.card);
	await expect.poll(() => game(page, (g) => g.hud.teach.mode)).toBe('controls');
	// The card takes a skip only after half a second.
	await page.waitForTimeout(700);
}

const cardPassed = (page: Page) => expect.poll(() => game(page, (g) => g.events.includes('intro:finished') && !g.hud.card)).toBe(true);

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

test('on the keyboard, Attack, Dash, a move and the press that passes the card never reach the heir', async ({ page }) => {
	await bootOnCard(page, 'card-input-keys');
	const before = await game(page, (g) => g.playerPosition!);
	for (const key of ['KeyJ', 'Space', 'KeyZ', 'ShiftLeft']) {
		await page.keyboard.press(key);
		await frames(page);
	}
	await page.keyboard.down('KeyD');
	await page.waitForTimeout(300);
	await page.keyboard.up('KeyD');
	expect(await game(page, (g) => g.hud.card), 'the card is still up').toBe(true);
	expect(await acted(page)).toEqual([]);
	const under = await game(page, (g) => g.playerPosition!);
	expect(Math.hypot(under.x - before.x, under.z - before.z)).toBeLessThan(0.01);

	await page.keyboard.press('KeyE');
	await cardPassed(page);
	await frames(page);
	expect(await acted(page), 'the E that passed the card').toEqual([]);
	expect(await game(page, (g) => g.hud.teach.tried)).toEqual([]);

	// In play the same keys act and tick off their lines.
	await page.keyboard.press('KeyJ');
	await expect.poll(() => acted(page)).toContain('player:attack');
	await expect.poll(() => game(page, (g) => g.hud.teach.tried)).toContain('attack');
});

test('on a pad, X under the card neither swings nor ticks off Attack', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await bootOnCard(page, 'card-input-pad');
	/** A pad button down for two frames and up for two, so every poll sees each edge. */
	const press = (button: number) =>
		page.evaluate(async (b) => {
			const pad = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[] } }).__pad;
			const f = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			pad.buttons[b] = { ...pad.buttons[b]!, pressed: true, value: 1 };
			await f();
			pad.buttons[b] = { ...pad.buttons[b]!, pressed: false, value: 0 };
			await f();
		}, button);
	await press(2);
	expect(await game(page, (g) => g.hud.card), 'X never passes the card').toBe(true);
	expect(await acted(page)).toEqual([]);
	// Y passes it.
	await press(3);
	await cardPassed(page);
	await frames(page);
	expect(await acted(page)).toEqual([]);
	expect(await game(page, (g) => g.hud.teach.tried)).not.toContain('attack');
});
