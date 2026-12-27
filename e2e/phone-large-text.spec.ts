import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/**
 * #515: on a phone at large text, what the HUD draws keeps off what the player needs. The toll prompt keeps off the
 * heir and the post, the Talk chip off Old Tollan, the coins off the inherited chest on the doorstep, and a place
 * line on its own sits at the foot of the screen, not mid-room. Boxes, not pixels, so `renderer=none`: the camera
 * still places everything. Shots keep the renderer: `CAPTURE=after npx playwright test e2e/phone-large-text.spec.ts`.
 */
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : 'renderer=none';
const shoot = (page: Page, name: string) => (CAPTURE ? page.screenshot({ path: `docs/pr-media/515/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());

type Box = { left: number; top: number; right: number; bottom: number };
type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	emit(type: string, payload: unknown): void;
	guardian?: { state: string };
	ctx: {
		bus: { on(type: string, fn: (p: Record<string, unknown>) => void): void };
		camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): Vec } } };
		run: { pouch: number };
		entities: { player: { teleport(p: object): void; position: Vec } | null; interactables: { all(): { id: string; position(): { x: number; y?: number; z: number } }[] } };
	};
};

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const frames = (page: Page, n = 3) =>
	page.evaluate((n) => new Promise<void>((done) => {
		let left = n;
		const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
		requestAnimationFrame(tick);
	}), n);

/** Every animation that ends has ended: the prompt rises in, so its box moves for a moment. */
async function settled(page: Page): Promise<void> {
	await frames(page);
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
	await frames(page);
}

/** Boxes on screen by selector, hidden ones left out. */
const boxes = (page: Page, sel: string) =>
	page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })), sel);

/** A thing in the world as a box on screen: `half` px either side of its foot, up to `height` metres over it. */
const worldBox = (page: Page, at: Vec, height: number, half: number) =>
	page.evaluate(({ at, height, half }) => {
		const g = window.__game as unknown as Hook;
		const V = g.ctx.camera.position.constructor;
		const px = (y: number) => {
			const p = new V(at.x, y, at.z).project(g.ctx.camera);
			return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
		};
		const foot = px(at.y);
		const top = px(at.y + height);
		return { left: foot.x - half, right: foot.x + half, top: top.y, bottom: foot.y };
	}, { at, height, half });

const where = (page: Page, suffix: string) => page.evaluate((suffix) => (window.__game as unknown as Hook).ctx.entities.interactables.all().find((i) => i.id.endsWith(suffix))!.position(), suffix);
const heir = (page: Page) => page.evaluate(() => ({ ...(window.__game as unknown as Hook).ctx.entities.player!.position }));

/** A tap on the field, right of the middle: touch becomes the device and the buttons come up. */
async function firstTouch(page: Page): Promise<void> {
	const view = page.viewportSize()!;
	await page.touchscreen.tap(view.width * 0.6, view.height * 0.3);
	await expect(page.locator('#touch-controls')).toBeVisible();
}

async function boot(page: Page, kingdom: string, textScale: number, query = ''): Promise<void> {
	await bootGame(page, kingdom, [RENDERER, query].filter(Boolean).join('&'));
	await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
	await firstTouch(page);
}

const PHONES = [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
];
const label = (view: { width: number; height: number }, scale: number) => `${view.width}x${view.height}-${scale * 100}`;

test.use({ hasTouch: true });
test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

for (const view of PHONES) {
	for (const textScale of [1, 2]) {
		test.describe(`at ${view.width}x${view.height} and ${textScale * 100}% text`, () => {
			test.use({ viewport: view });

			test('the toll prompt keeps off the heir and the post', async ({ page }) => {
				await boot(page, `toll-${label(view, textScale)}`, textScale, 'room=ruined-bridge');
				await page.waitForFunction(() => (window.__game as unknown as Hook).guardian?.state === 'guard');
				// A short pouch refused at the post, as the QA had it: "30 needed" under the pouch pushed the prompt lower still.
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
				await expect(page.locator('#hud-interact')).toContainText('You carry 12');
				await expect(page.locator('.hud-pouch-short')).toBeVisible();
				// The camera follows the heir to the post.
				await frames(page, 30);
				await settled(page);
				if (textScale === 2) await shoot(page, `${label(view, textScale)}-toll`);
				const [prompt] = await boxes(page, '#hud-interact');
				const post = await where(page, ':toll:toll-post');
				const heirBox = await worldBox(page, await heir(page), 1.8, 12);
				const postBox = await worldBox(page, { x: post.x, y: 0, z: post.z }, 1.2, 6);
				expect(overlaps(prompt!, heirBox), `prompt ${JSON.stringify(prompt)} over the heir ${JSON.stringify(heirBox)}`).toBe(false);
				expect(overlaps(prompt!, postBox), `prompt ${JSON.stringify(prompt)} over the post ${JSON.stringify(postBox)}`).toBe(false);
			});

			test("the Talk chip keeps off Old Tollan at the deck's foot", async ({ page }) => {
				await boot(page, `talk-${label(view, textScale)}`, textScale, 'room=ruined-bridge');
				await page.waitForFunction(() => (window.__game as unknown as Hook).guardian?.state === 'guard');
				// With one thing in reach a phone shows no chip (#703), so there is a second.
				await page.evaluate(() => {
					const { player, interactables } = (window.__game as unknown as { ctx: { entities: { player: { position: { x: number; z: number } }; interactables: { add(i: unknown): void } } } }).ctx.entities;
					const { x, z } = player.position;
					interactables.add({ id: 'test:second', roomId: 'ruined-bridge', radius: 9, prompt: 'prompt.open', position: () => ({ x: x + 6, y: 0, z }), enabled: () => true, interact: () => {} });
				});
				await expect(page.locator('#hud-interact')).toBeVisible();
				await settled(page);
				if (textScale === 2) await shoot(page, `${label(view, textScale)}-talk`);
				const [chip] = await boxes(page, '#hud-interact');
				const head = await where(page, ':npc:troll');
				const troll = await worldBox(page, { x: head.x, y: 0, z: head.z }, head.y ?? 3, 20);
				expect(overlaps(chip!, troll), `chip ${JSON.stringify(chip)} over Old Tollan ${JSON.stringify(troll)}`).toBe(false);
				for (const g of await boxes(page, '.hud-guardian > *')) expect(overlaps(chip!, g), `chip ${JSON.stringify(chip)} over the guardian's ${JSON.stringify(g)}`).toBe(false);
				for (const hud of await boxes(page, '.hud-tl > *, .hud-tr')) expect(overlaps(chip!, hud), `chip ${JSON.stringify(chip)} over the HUD ${JSON.stringify(hud)}`).toBe(false);
			});

			test('a place line on its own sits at the foot of the screen', async ({ page }) => {
				// A later heir, so the first-run panel isn't under the line: alone, it is what the QA saw mid-room.
				const kingdom = `place-${label(view, textScale)}`;
				await boot(page, kingdom, textScale);
				await page.evaluate(() => window.__game!.do('nextGeneration'));
				await page.waitForFunction(() => window.__game!.generation === 2);
				await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&room=back-alley${RENDERER ? `&${RENDERER}` : ''}`);
				await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
				await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
				await firstTouch(page);
				const caption = page.locator('.hud-bark[data-anchor="caption"]');
				await expect(caption).toContainText('North stands the forest gate');
				await settled(page);
				if (textScale === 2) await shoot(page, `${label(view, textScale)}-place`);
				const [line] = await boxes(page, '.hud-bark[data-anchor="caption"]');
				expect(view.height - line!.bottom, `the line ${JSON.stringify(line)} ends near the foot`).toBeLessThanOrEqual(50);
			});
		});
	}
}

test.describe('at 568x320', () => {
	test.use({ viewport: { width: 568, height: 320 } });
	for (const textScale of [1, 1.5, 2]) {
		test(`the coins keep off the inherited chest at ${textScale * 100}% text`, async ({ page }) => {
			await boot(page, `chest-${textScale * 10}`, textScale);
			await settled(page);
			await shoot(page, `568x320-${textScale * 100}-chest`);
			const at = await where(page, ':inherited-chest');
			const chest = await worldBox(page, { x: at.x, y: 0, z: at.z }, 0.9, 20);
			for (const hud of await boxes(page, '.hud-tl > *')) expect(overlaps(chest, hud), `the HUD ${JSON.stringify(hud)} over the chest ${JSON.stringify(chest)}`).toBe(false);
		});
	}
});

// An iPad held sideways at 200% text is under 30em tall too, but it is no phone: its prompt keeps full size and its
// coins stay under the hearts, as on main (#531 review).
for (const view of [{ width: 1180, height: 820 }, { width: 1024, height: 768 }]) {
	test.describe(`an iPad at ${view.width}x${view.height}`, () => {
		test.use({ viewport: view });
		test('keeps its full-size prompt and the coins under the hearts at 200% text', async ({ page }) => {
			await boot(page, `ipad-${view.width}`, 2);
			const seen = await page.evaluate(() => {
				const css = (sel: string) => getComputedStyle(document.querySelector(sel)!);
				return { hud: css('.ana-hud').fontSize, prompt: css('.hud-interact').fontSize, columns: css('.hud-tl').gridTemplateColumns };
			});
			expect(seen.prompt, 'the prompt at the HUD text size').toBe(seen.hud);
			expect(parseFloat(seen.prompt), 'the prompt at 200% text').toBeGreaterThan(24);
			expect(seen.columns.trim().split(/\s+/), 'one column: the coins under the hearts').toHaveLength(1);
			const [hearts] = await boxes(page, '.hud-hearts');
			const [coins] = await boxes(page, '.hud-coins');
			expect(coins!.top, 'the coins under the hearts').toBeGreaterThanOrEqual(hearts!.bottom);
		});
	});
}
