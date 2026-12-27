import type { Page } from '@playwright/test';
import { expect, Fingers, gotoGame, test, type Point } from '../game';

/**
 * #430: a first session on a phone held sideways, every input a finger. Runs in the `phone` project (844x390,
 * touch, isMobile), and the touches are raw touch events, never the `ctx.input.touch` hooks. State, events and
 * DOM boxes only, so the game boots with `renderer=none`.
 */

type Logged = { type: string; payload: Record<string, unknown> };
type Hook = {
	paused: boolean;
	menuTab: string | null;
	playerPosition: { x: number; y: number; z: number } | null;
	bus: { log: Logged[] };
	story: { shown: { speaker: string | null }[] };
	touch: { shown: boolean; use: boolean; stick: { down: boolean } };
	hud: { card: boolean };
	ctx: { input: { device: string }; entities: { hurried: boolean; player: { controllable: boolean } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const count = (page: Page, type: string) => page.evaluate((t) => (window.__game as unknown as Hook).bus.log.filter((e) => e.type === t).length, type);

async function centre(page: Page, selector: string): Promise<Point> {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const button = (action: string) => `#touch-controls .touch-button[data-action="${action}"]`;

/** Beside Old Maren, who stands at (0.3, -2.2) in the village (rooms/village.ts): where the heir walks to talk. */
const BESIDE_MAREN = { x: 1.3, z: -2.2 };

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

test('a first session by touch: the card, the stick, Attack, Dash, Use on Old Maren, and the menu', async ({ page }) => {
	// No skipIntro: the first card plays, and a tap passes it.
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=phone-touch-play&renderer=none');
	await page.waitForFunction(() => (window.__game as unknown as Hook | undefined)?.hud?.card === true);
	// A phone has no fine pointer, so touch is the device before the first finger lands (#426).
	expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
	const fingers = await Fingers.on(page);
	const view = page.viewportSize()!;

	for (let i = 0; i < 60 && (await game(page, (g) => g.hud.card)); i++) await fingers.tap(1, { x: view.width * 0.6, y: view.height * 0.5 });
	expect(await game(page, (g) => g.hud.card)).toBe(false);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
	await expect(page.locator('#touch-controls')).toBeVisible();

	// The stick: a thumb in the left half, slid toward the spot beside Old Maren until the heir is there.
	const base = { x: view.width * 0.2, y: view.height * 0.65 };
	const start = (await game(page, (g) => g.playerPosition))!;
	await fingers.down(1, base);
	let at = start;
	for (let i = 0; i < 120; i++) {
		const dx = BESIDE_MAREN.x - at.x;
		const dz = BESIDE_MAREN.z - at.z;
		const far = Math.hypot(dx, dz);
		if (far < 0.4) break;
		// Full tilt while far, gentler near, so the heir stops on the spot rather than past it.
		const reach = 40 * Math.min(1, far / 1.5 + 0.35);
		await fingers.move(1, { x: base.x + (dx / far) * reach, y: base.y + (dz / far) * reach });
		at = (await game(page, (g) => g.playerPosition))!;
	}
	expect(await game(page, (g) => g.touch.stick.down)).toBe(true);
	await fingers.up(1);
	expect(Math.hypot(at.x - start.x, at.z - start.z)).toBeGreaterThan(0.5);
	expect(Math.hypot(at.x - BESIDE_MAREN.x, at.z - BESIDE_MAREN.z)).toBeLessThan(0.6);
	expect(await game(page, (g) => g.touch.stick.down)).toBe(false);

	// Use shows once someone is in reach, and a tap on it is a word with Old Maren.
	await expect.poll(() => game(page, (g) => g.touch.use)).toBe(true);
	// But not while there is something more pressing, such as the river coming back (#588).
	await game(page, (g) => void (g.ctx.entities.hurried = true));
	await expect.poll(() => game(page, (g) => g.touch.use)).toBe(false);
	await game(page, (g) => void (g.ctx.entities.hurried = false));
	await expect.poll(() => game(page, (g) => g.touch.use)).toBe(true);
	const said = await game(page, (g) => g.story.shown.length);
	await fingers.tap(2, await centre(page, button('interact')));
	await expect.poll(async () => (await game(page, (g) => g.story.shown.map((l) => l.speaker))).slice(said)).toContain('Old Maren');

	// Attack and Dash, each a tap on its button.
	const swings = await count(page, 'player:attack');
	await fingers.tap(2, await centre(page, button('attack')));
	await expect.poll(() => count(page, 'player:attack')).toBe(swings + 1);
	const dashes = await count(page, 'player:dash');
	await fingers.tap(2, await centre(page, button('dash')));
	await expect.poll(() => count(page, 'player:dash')).toBe(dashes + 1);

	// The Pause button opens the menu on Settings; a tap switches tab, and Resume plays on.
	await fingers.tap(3, await centre(page, '#touch-controls .touch-menu-button[data-action="pause"]'));
	await expect(page.locator('#settings-menu')).toBeVisible();
	expect(await game(page, (g) => ({ paused: g.paused, tab: g.menuTab }))).toEqual({ paused: true, tab: 'settings' });
	await fingers.tap(3, await centre(page, '#tab-family'));
	await expect.poll(() => game(page, (g) => g.menuTab)).toBe('family');
	await fingers.tap(3, await centre(page, '#menu-resume'));
	await expect(page.locator('#settings-menu')).toBeHidden();
	await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
	await expect(page.locator('#touch-controls')).toBeVisible();
});
