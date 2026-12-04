import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

/**
 * #477: on a phone at large text, what hangs over the world keeps off the HUD and the on-screen buttons. Old Tollan's
 * bubble stays over Use, Attack and Dash and whole on screen; the Bank coins prompt stays under the hearts and coins.
 * Boxes, not pixels, so `renderer=none`: the camera still places both. Shots keep the renderer:
 * `CAPTURE=after npx playwright test e2e/phone-bubbles.spec.ts`.
 */
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : '&renderer=none';
const shoot = (page: Page, name: string) => (CAPTURE ? page.screenshot({ path: `docs/pr-media/477/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());

type Box = { left: number; top: number; right: number; bottom: number };
type Hook = GameHook & {
	step(n?: number): void;
	press(action: string, down?: boolean): void;
	emit(type: string, payload: unknown): void;
	do(action: string, ...args: unknown[]): unknown;
	loot: { bankSpot: { x: number; z: number } | null };
	guardian?: { state: string };
	ctx: { run: { pouch: number }; bus: { on(type: string, fn: (p: Record<string, unknown>) => void): void }; entities: { player: { teleport(p: object): void } | null } };
};

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const frames = (page: Page, n = 3) =>
	page.evaluate((n) => new Promise<void>((done) => {
		let left = n;
		const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
		requestAnimationFrame(tick);
	}), n);

/** Every animation that ends has ended: the prompt and a bubble rise in, so their boxes move for a moment. */
async function settled(page: Page): Promise<void> {
	await frames(page);
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
	await frames(page);
}

/** Boxes on screen by selector, hidden ones left out. */
const boxes = (page: Page, sel: string) =>
	page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })), sel);

/** A tap on the field, right of the middle: touch becomes the device and the buttons come up. */
async function firstTouch(page: Page): Promise<void> {
	const view = page.viewportSize()!;
	await page.touchscreen.tap(view.width * 0.6, view.height * 0.3);
	await expect(page.locator('#touch-controls')).toBeVisible();
}

const PHONES = [
	{ width: 568, height: 320 },
	{ width: 667, height: 375 },
	{ width: 844, height: 390 },
];

test.use({ hasTouch: true });
test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

for (const view of PHONES) {
	for (const textScale of [1.5, 2]) {
		test.describe(`at ${view.width}x${view.height} and ${textScale * 100}% text`, () => {
			test.use({ viewport: view });

			test("Old Tollan's bubble is whole on screen and over the on-screen buttons", async ({ page }) => {
				await bootGame(page, `phone-bubble-${view.width}-${textScale * 10}`, `room=ruined-bridge${RENDERER}`);
				await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
				await firstTouch(page);
				await page.waitForFunction(() => (window.__game as unknown as Hook).guardian?.state === 'guard');
				// A short pouch at the post: the troll's longest answer, the one the QA saw run off the screen.
				await page.evaluate(() => {
					const g = window.__game as unknown as Hook;
					g.ctx.run.pouch = 12;
					g.ctx.bus.on('pouch:spend', (p) => queueMicrotask(() => g.emit('pouch:refused', { ...p, pouch: g.ctx.run.pouch })));
					g.ctx.entities.player!.teleport({ x: -3, y: 0, z: 12.6 });
					g.step(2);
					g.press('interact');
					g.step(2);
					g.press('interact', false);
					g.step(2);
				});
				const bubble = page.locator('.hud-bark[data-anchor="world"]');
				await expect(bubble).toContainText('Come back heavier');
				// Past its rise-in animation.
				await settled(page);
				await shoot(page, `${view.width}x${view.height}-${textScale * 100}-tollan`);
				const [rect] = await boxes(page, '.hud-bark[data-anchor="world"]');
				expect(rect, 'the bubble').toBeTruthy();
				expect(rect!.top, 'the bubble on screen').toBeGreaterThanOrEqual(0);
				expect(rect!.bottom, 'the bubble on screen').toBeLessThanOrEqual(view.height);
				expect(rect!.left, 'the bubble on screen').toBeGreaterThanOrEqual(0);
				expect(rect!.right, 'the bubble on screen').toBeLessThanOrEqual(view.width);
				const buttons = await boxes(page, '#touch-controls .touch-button');
				expect(buttons.length, 'the on-screen buttons').toBeGreaterThan(0);
				for (const b of buttons) expect(overlaps(rect!, b), `bubble ${JSON.stringify(rect)} over a button ${JSON.stringify(b)}`).toBe(false);
				// Nor over the troll's name and bar at top centre.
				for (const g of await boxes(page, '.hud-guardian > *')) expect(overlaps(rect!, g), `bubble ${JSON.stringify(rect)} over the guardian's ${JSON.stringify(g)}`).toBe(false);
			});

			test('the Bank coins prompt keeps under the hearts and the coins', async ({ page }) => {
				await bootGame(page, `phone-bank-${view.width}-${textScale * 10}`, RENDERER.slice(1));
				await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
				await firstTouch(page);
				await page.evaluate(() => {
					const g = window.__game as unknown as Hook;
					g.ctx.run.pouch = 12;
					const spot = g.loot.bankSpot!;
					g.ctx.entities.player!.teleport({ x: spot.x, y: 0, z: spot.z + 1.2 });
					g.step(2);
				});
				await expect(page.locator('#hud-interact')).toBeVisible();
				await settled(page);
				await shoot(page, `${view.width}x${view.height}-${textScale * 100}-bank`);
				const [prompt] = await boxes(page, '#hud-interact');
				for (const hud of await boxes(page, '.hud-hearts, .hud-coins, .hud-tr')) expect(overlaps(prompt!, hud), `prompt ${JSON.stringify(prompt)} over the HUD ${JSON.stringify(hud)}`).toBe(false);
			});
		});
	}
}
