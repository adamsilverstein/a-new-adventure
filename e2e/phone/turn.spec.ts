import type { Page } from '@playwright/test';
import { bootGame, expect, Fingers, test } from '../game';

/**
 * #430: turning the phone mid-play, in the `phone` project. Upright, the turn card covers a paused game; back
 * sideways, play goes on with no menu. A turn is a viewport resize, which is what the card reads (#428).
 */

type Hook = {
	tick: number;
	paused: boolean;
	menuTab: string | null;
	turnCard: { shown: boolean; holds: boolean };
	touch: { shown: boolean; stick: { down: boolean } };
	ctx: { input: { device: string; move(): { x: number; y: number } }; entities: { player: { controllable: boolean } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
/** Lets `n` frames go by and says how many fixed steps ran in them. A paused game runs none. */
const stepsOver = (page: Page, n: number) =>
	page.evaluate(
		(n) =>
			new Promise<number>((done) => {
				const g = window.__game as unknown as { tick: number };
				const before = g.tick;
				let left = n;
				const frame = () => (--left > 0 ? requestAnimationFrame(frame) : done(g.tick - before));
				requestAnimationFrame(frame);
			}),
		n,
	);

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

test('upright, the turn card pauses the game and lets go of the stick; sideways again, play goes on', async ({ page }) => {
	await bootGame(page, 'phone-turn', 'renderer=none');
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
	const sideways = page.viewportSize()!;
	const card = page.locator('#turn-card');
	await expect(card).toBeHidden();

	// A thumb on the stick as the phone turns.
	const fingers = await Fingers.on(page);
	const base = { x: sideways.width * 0.2, y: sideways.height * 0.65 };
	await fingers.down(1, base);
	await fingers.move(1, { x: base.x + 40, y: base.y });
	expect(await game(page, (g) => g.touch.stick.down)).toBe(true);

	await page.setViewportSize({ width: sideways.height, height: sideways.width });
	await expect(card).toBeVisible();
	await expect(card).toHaveText('Turn your device sideways to play.');
	expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard, stick: g.touch.stick.down, move: g.ctx.input.move() }))).toEqual({
		paused: true,
		card: { shown: true, holds: true },
		stick: false,
		move: { x: 0, y: 0 },
	});
	expect(await stepsOver(page, 5)).toBe(0);
	await fingers.up(1);

	await page.setViewportSize(sideways);
	await expect(card).toBeHidden();
	expect(await game(page, (g) => ({ paused: g.paused, tab: g.menuTab, device: g.ctx.input.device }))).toEqual({ paused: false, tab: null, device: 'touch' });
	await expect(page.locator('#settings-menu')).toBeHidden();
	await expect.poll(() => stepsOver(page, 5)).toBeGreaterThan(0);
	await expect(page.locator('#touch-controls')).toBeVisible();
});
