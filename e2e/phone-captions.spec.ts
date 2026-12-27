import type { Page } from '@playwright/test';
import { bootGame, expect, Fingers, gotoGame, test, type GameHook } from './game';

/**
 * On the smallest phone a place line waits for what would push it up the screen (#532, #533). Under an item's toast
 * it rose over the coins and off the top; over the first-run panel it rose onto the village waystone it names.
 * Boxes, not pixels, so `renderer=none`. Shots: `CAPTURE=after npx playwright test e2e/phone-captions.spec.ts`.
 */
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : 'renderer=none';
const shoot = (page: Page, name: string) => (CAPTURE ? page.screenshot({ path: `docs/pr-media/532-533/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());

type Box = { left: number; top: number; right: number; bottom: number };
type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	emit(type: string, payload: unknown): void;
	hud: { item: string | null; barks: string[]; teach: { mode: string; held: boolean; tried: string[]; left: number } };
	ctx: {
		scene: { getObjectByName(name: string): { position: Vec } | undefined };
		camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): Vec } } };
		kingdom: { update(fn: (k: { seals: Record<string, object> }) => void): void; save(): void };
	};
};

const SMALL = { width: 568, height: 320 };
/** An iPhone held sideways, as phone-layout.spec sets it: the notch on both sides, the home indicator at the foot. */
const INSETS = { top: 0, right: 47, bottom: 21, left: 47 };
const GATE = 'North stands the forest gate';
const WAYSTONE = 'The waystone by the doorstep is lit.';

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const frames = (page: Page, n = 3) =>
	page.evaluate((n) => new Promise<void>((done) => {
		let left = n;
		const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
		requestAnimationFrame(tick);
	}), n);

/** Every animation that ends has ended: toasts rise in, so their boxes move for a moment. */
async function settled(page: Page): Promise<void> {
	await frames(page);
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
	await frames(page);
}

/** Boxes on screen by selector, hidden ones left out. */
const boxes = (page: Page, sel: string) =>
	page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })), sel);

/** A point in the room in screen px. */
const toScreen = (page: Page, at: Vec) =>
	page.evaluate((at) => {
		const g = window.__game as unknown as Hook;
		const V = g.ctx.camera.position.constructor;
		const p = new V(at.x, at.y, at.z).project(g.ctx.camera);
		return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
	}, at);

const caption = (page: Page) => page.locator('.hud-bark[data-anchor="caption"]');

test.use({ hasTouch: true, viewport: SMALL });
test.beforeEach(() => {
	// Boots the game twice; slow on a busy machine.
	test.slow();
});

for (const textScale of [1.5, 2]) {
	test(`with a notch at ${textScale * 100}% text, a place line waits for an item's toast, off the coins and whole on screen (#533)`, async ({ page }) => {
		const kingdom = `captions-item-${textScale * 10}`;
		await bootGame(page, kingdom, 'renderer=none');
		// A later heir: no first-run panel in the column.
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await page.waitForFunction(() => window.__game!.generation === 2);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&room=back-alley${RENDERER ? `&${RENDERER}` : ''}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.addStyleTag({ content: `:root { --safe-top: ${INSETS.top}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; --safe-left: ${INSETS.left}px; }` });
		// Unhurt: the alley's enemies could fell an heir left standing, and the next heir's line took this one's place.
		await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s, damageTaken: 0 }), textScale);
		await page.touchscreen.tap(SMALL.width * 0.6, SMALL.height * 0.3);
		await expect(page.locator('#touch-controls')).toBeVisible();
		await expect(caption(page)).toContainText(GATE);
		await page.evaluate(() => (window.__game as unknown as Hook).emit('item:granted', { itemId: 'ember-charm', source: 'chest' }));
		await expect(page.locator('.hud-item')).toBeVisible();
		await settled(page);
		await shoot(page, `568x320-${textScale * 100}-notch-item`);
		const [coins] = await boxes(page, '.hud-coins');
		for (const line of await boxes(page, '.hud-bark[data-anchor="caption"]')) {
			expect(overlaps(line, coins!), `the line ${JSON.stringify(line)} over the coins ${JSON.stringify(coins)}`).toBe(false);
			expect(line.top, `the line ${JSON.stringify(line)} whole on screen`).toBeGreaterThanOrEqual(0);
		}
		// The toast goes, and the line is still there to be read, whole and off the coins.
		await page.waitForFunction(() => (window.__game as unknown as Hook).hud.item === null, undefined, { timeout: 15_000 });
		await expect(caption(page)).toBeVisible();
		await expect(caption(page)).toContainText(GATE);
		await settled(page);
		const [after] = await boxes(page, '.hud-bark[data-anchor="caption"]');
		expect(after!.top).toBeGreaterThanOrEqual(0);
		expect(overlaps(after!, coins!), `the line ${JSON.stringify(after)} over the coins`).toBe(false);
	});
}

for (const textScale of [1, 1.5, 2]) {
	test(`in the first run at ${textScale * 100}% text, the line that points at the village waystone keeps off it (#532)`, async ({ page }) => {
		const kingdom = `captions-waystone-${textScale * 10}`;
		await bootGame(page, kingdom, 'renderer=none');
		await page.evaluate((s) => {
			const g = window.__game as unknown as Hook;
			g.do('setSettings', { textScale: s });
			g.ctx.kingdom.update((k) => (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Someone', outcome: 'spared' }));
			g.ctx.kingdom.save();
		}, textScale);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER ? `&${RENDERER}` : ''}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		expect(await page.evaluate(() => window.__game!.generation)).toBe(1);
		await expect(caption(page)).toContainText(WAYSTONE);
		// The first heir's controls panel is up, out of sight or not.
		expect(await page.evaluate(() => (window.__game as unknown as Hook).hud.teach.mode)).toBe('controls');
		await settled(page);
		await shoot(page, `568x320-${textScale * 100}-waystone`);
		const [line] = await boxes(page, '.hud-bark[data-anchor="caption"]');
		const stone = await page.evaluate(() => (window.__game as unknown as Hook).ctx.scene.getObjectByName('waystone:village-square')!.position);
		// The stone's front corners at its foot: its lowest points on screen.
		for (const dx of [-0.45, 0.45]) {
			const p = await toScreen(page, { x: stone.x + dx, y: 0, z: stone.z + 0.35 });
			expect(p.y, `the stone's foot at ${p.y} px under the line from ${line!.top} px`).toBeLessThan(line!.top);
		}
		// The line is read in full, then the panel comes back with its time.
		await page.waitForFunction(() => !(window.__game as unknown as Hook).hud.barks.some((l) => l.startsWith('The waystone')), undefined, { timeout: 20_000 });
		await frames(page);
		await expect(page.locator('.hud-teach')).toBeVisible();
	});
}

test("the first heir's moves still tick while the panel steps aside for the opening line (#538)", async ({ page }) => {
	await bootGame(page, 'captions-first-moves', 'renderer=none');
	const hud = () => page.evaluate(() => (window.__game as unknown as Hook).hud);
	await expect(caption(page)).toBeVisible();
	await expect.poll(async () => (await hud()).teach.held).toBe(true);
	expect((await hud()).teach.tried).toEqual([]);
	// A thumb on the stick, slid up, while the line is still up and the panel out of sight.
	const fingers = await Fingers.on(page);
	const base = { x: SMALL.width * 0.2, y: SMALL.height * 0.65 };
	await fingers.down(1, base);
	await fingers.move(1, { x: base.x, y: base.y - 40 });
	await frames(page, 5);
	await fingers.up(1);
	const seen = await hud();
	expect(seen.teach.held, 'still out of the way of the line').toBe(true);
	expect(seen.teach.tried).toContain('move');
	// Its time waits all the same.
	expect(seen.teach.left).toBe(20);
});

test('when an item\'s toast goes, the Cast line makes way for a waiting place line without a flash', async ({ page }) => {
	await bootGame(page, 'captions-cast', 'renderer=none');
	await page.touchscreen.tap(SMALL.width * 0.6, SMALL.height * 0.3);
	await expect(caption(page)).toBeVisible();
	// What is in the column on each frame, from the find until the place line has gone.
	const seen = await page.evaluate(() => new Promise<string[]>((done) => {
		const shown = (sel: string) => (document.querySelector(sel)?.getBoundingClientRect().height ?? 0) > 0;
		const states: string[] = [];
		(window.__game as unknown as Hook).emit('item:granted', { itemId: 'ember-charm', source: 'chest' });
		const tick = () => {
			const now = [shown('.hud-item') && 'toast', shown('#hud-teach') && 'cast', shown('.hud-bark[data-anchor="caption"]') && 'place'].filter(Boolean).join('+');
			if (now !== states.at(-1)) states.push(now);
			if (states.includes('place') && states.at(-1) === 'cast') done(states);
			else requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}));
	expect(seen.slice(seen.indexOf('toast+cast'), seen.indexOf('toast+cast') + 2)).toEqual(['toast+cast', 'place']);
});
