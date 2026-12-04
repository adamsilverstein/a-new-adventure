import type { Page } from '@playwright/test';
import { expect, gotoGame, test } from './game';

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

/** A fresh kingdom on its first card, with the controls panel waiting under it. */
async function bootOnCard(page: Page, kingdom: string, waitMs = 700): Promise<void> {
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && (window.__game as unknown as Hook).hud.card);
	await expect.poll(() => game(page, (g) => g.hud.teach.mode)).toBe('controls');
	// The card takes a skip only after half a second.
	if (waitMs) await page.waitForTimeout(waitMs);
}

const cardPassed = (page: Page) => expect.poll(() => game(page, (g) => g.events.includes('intro:finished') && !g.hud.card)).toBe(true);

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

/**
 * Keys pressed in the page, a frame down and a frame up each, so a slow machine's card can't run out between
 * round trips. Says, per key, whether the card was still up when it was let go.
 */
function keysOnCard(page: Page, codes: string[], holdMs = 0): Promise<Record<string, boolean>> {
	return page.evaluate(
		async ([codes, holdMs]) => {
			const frame = () => new Promise((r) => requestAnimationFrame(r));
			const card = () => (window.__game as unknown as { hud: { card: boolean } }).hud.card;
			const out: Record<string, boolean> = {};
			for (const code of codes) {
				window.dispatchEvent(new KeyboardEvent('keydown', { code }));
				await frame();
				if (holdMs) await new Promise((r) => setTimeout(r, holdMs));
				window.dispatchEvent(new KeyboardEvent('keyup', { code }));
				await frame();
				out[code] = card();
			}
			return out;
		},
		[codes, holdMs] as const,
	);
}

/** Records each act the heir makes, and whether a card was up when it happened. */
async function watchActs(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as unknown as { hud: { card: boolean }; bus: { on(type: string, fn: () => void): void } };
		const acts: { type: string; card: boolean }[] = ((window as unknown as { __acts: unknown[] }).__acts = []);
		for (const type of ['player:attack', 'player:dash', 'player:interact']) g.bus.on(type, () => acts.push({ type, card: g.hud.card }));
	});
}
const acts = (page: Page) => page.evaluate(() => (window as unknown as { __acts: { type: string; card: boolean }[] }).__acts);

test('on the keyboard, Attack, Dash, a move and the press that passes the card never reach the heir', async ({ page }) => {
	await bootOnCard(page, 'card-input-keys', 0);
	await watchActs(page);
	const before = await game(page, (g) => g.playerPosition!);
	const up = { ...(await keysOnCard(page, ['KeyJ', 'Space', 'KeyZ', 'ShiftLeft'])), ...(await keysOnCard(page, ['KeyD'], 150)) };
	expect(up.KeyJ, 'J was pressed and let go on the card').toBe(true);
	// Nothing the heir did while the card was up.
	expect((await acts(page)).filter((a) => a.card)).toEqual([]);
	if (up.KeyD) {
		const under = await game(page, (g) => g.playerPosition!);
		expect(Math.hypot(under.x - before.x, under.z - before.z)).toBeLessThan(0.01);
	}

	// The card takes a skip only after half a second.
	await page.waitForTimeout(600);
	const eOnCard = await game(page, (g) => g.hud.card);
	await page.keyboard.press('KeyE');
	await cardPassed(page);
	await frames(page);
	// The E that passed the card reaches nothing behind it, not even as a press at nothing.
	if (eOnCard) expect((await acts(page)).map((a) => a.type)).not.toContain('player:interact');
	const tried = await game(page, (g) => g.hud.teach.tried);
	if (up.KeyJ && up.KeyZ) expect(tried).not.toContain('attack');
	if (up.Space && up.ShiftLeft) expect(tried).not.toContain('dash');
	if (up.KeyD) expect(tried).not.toContain('move');

	// In play the same keys act and tick off their lines.
	await page.keyboard.press('KeyJ');
	await expect.poll(async () => (await acts(page)).map((a) => a.type)).toContain('player:attack');
	await expect.poll(() => game(page, (g) => g.hud.teach.tried)).toContain('attack');
});

test('on a pad, X under the card neither swings nor ticks off Attack', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await bootOnCard(page, 'card-input-pad', 0);
	await watchActs(page);
	/** A pad button down for two frames and up for two, so every poll sees each edge. True if the card was up throughout. */
	const press = (button: number) =>
		page.evaluate(async (b) => {
			const pad = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[] } }).__pad;
			const card = () => (window.__game as unknown as { hud: { card: boolean } }).hud.card;
			const f = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			pad.buttons[b] = { ...pad.buttons[b]!, pressed: true, value: 1 };
			await f();
			pad.buttons[b] = { ...pad.buttons[b]!, pressed: false, value: 0 };
			await f();
			return card();
		}, button);
	const xOnCard = await press(2);
	expect(xOnCard, 'X was pressed and let go on the card; X never passes it').toBe(true);
	expect((await acts(page)).filter((a) => a.card)).toEqual([]);
	// Y passes it, after the card's half second.
	await page.waitForTimeout(600);
	const yOnCard = await game(page, (g) => g.hud.card);
	await press(3);
	await cardPassed(page);
	await frames(page);
	if (yOnCard) expect(await acts(page)).toEqual([]);
	expect(await game(page, (g) => g.hud.teach.tried)).not.toContain('attack');
});
