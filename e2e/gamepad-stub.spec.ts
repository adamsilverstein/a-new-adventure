import type { BrowserContext, Page } from '@playwright/test';
import { bootGame, expect, gotoGame, hideGamepads, test, type GameHook } from './game';

type Hook = GameHook & { menuTab: string | null; ctx: { input: { device: string; move(): { x: number; y: number } } } };
type DeskPad = { axes: number[] };
const input = (page: Page) =>
	page.evaluate(() => {
		const input = (window.__game as unknown as Hook).ctx.input;
		return { device: input.device, move: input.move(), pads: navigator.getGamepads().length };
	});
/** A test's own pad, set the way hud.spec.ts sets one: by assignment, which a stub run after it could overwrite. */
const ownPad = () => {
	const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }));
	const pad = { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
	navigator.getGamepads = () => [pad as unknown as Gamepad];
};
const ready = (page: Page) => page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Stands in for a pad on the desk: on the prototype, where the browser's own `getGamepads` is, stick right and A down. */
async function realPad(target: Page | BrowserContext): Promise<void> {
	await target.addInitScript(() => {
		const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }));
		const pad = { connected: true, index: 0, id: 'desk pad', mapping: 'standard', axes: [1, 0, 0, 0], buttons, timestamp: 0 };
		Navigator.prototype.getGamepads = () => [pad as unknown as Gamepad];
		(window as unknown as { __deskPad: DeskPad }).__deskPad = pad;
	});
}

/** Open the menu on Family, then let the stick go and push it right again: a pad in someone's hands. Returns the tab that is left showing. */
async function steerFromFamily(page: Page): Promise<string | null> {
	await page.evaluate(() => window.__game!.do('openMenu', 'family'));
	for (const x of [0, 1]) {
		await page.evaluate((to) => void ((window as unknown as { __deskPad: DeskPad }).__deskPad.axes[0] = to), x);
		await frames(page);
	}
	return page.evaluate(() => (window.__game as unknown as Hook).menuTab);
}

test.describe("the machine's gamepad and the suite (#448)", () => {
	test('the pad reaches a page in a context made without the stub', async ({ browser, baseURL }) => {
		// eslint-disable-next-line no-restricted-syntax -- the one context left bare: it shows what every other test is spared.
		const bare = await browser.newContext({ baseURL });
		await realPad(bare);
		const page = await bare.newPage();
		await page.goto('/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-bare');
		await ready(page);
		await expect.poll(async () => (await input(page)).device).toBe('gamepad');
		expect((await input(page)).move.x).toBe(1);
		// And it works the menu: right on the stick turns Family to Map (#452).
		expect(await steerFromFamily(page)).toBe('map');
		await bare.close();
	});

	test("the test's context hides it from a bare page.goto, a second tab and a popup (#456)", async ({ context, page }) => {
		await realPad(context);
		await page.goto('/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-plain');
		await ready(page);
		const tab = await context.newPage();
		await tab.goto('/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-tab');
		await ready(tab);
		const [popup] = await Promise.all([
			page.waitForEvent('popup'),
			page.evaluate(() => void window.open('/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-popup')),
		]);
		await ready(popup);
		for (const each of [page, tab, popup]) {
			await frames(each);
			expect(await input(each)).toEqual({ device: 'keyboard', move: { x: 0, y: 0 }, pads: 0 });
		}
	});

	for (const [name, open] of [
		['bootGame', (page: Page) => bootGame(page, 'pad-stub-boot', 'renderer=none')],
		['gotoGame', (page: Page) => gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-goto')],
	] as const) {
		test(`a page loaded with ${name} has it hidden, on the first load and on a reload`, async ({ page }) => {
			await realPad(page);
			for (const again of [false, true]) {
				if (again) await page.reload();
				else await open(page);
				await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
				await frames(page);
				expect(await input(page)).toEqual({ device: 'keyboard', move: { x: 0, y: 0 }, pads: 0 });
			}
			expect(await steerFromFamily(page)).toBe('family');
		});
	}

	test("a test's own pad still shows, added before the load or after it", async ({ page }) => {
		await realPad(page);
		await bootGame(page, 'pad-stub-after', 'renderer=none');
		await page.evaluate(() => {
			const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }));
			window.__pads!.push({ connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 });
		});
		await expect.poll(async () => (await input(page)).device).toBe('gamepad');
		expect((await input(page)).move.x).toBe(0);

		// Set before the load, on a page of the test's context: the context's stub runs first, then the pad.
		const other = await page.context().newPage();
		await other.addInitScript(ownPad);
		await bootGame(other, 'pad-stub-before', 'renderer=none');
		await expect.poll(async () => (await input(other)).device).toBe('gamepad');
	});

	test("a test's own pad set ahead of the stub is kept, not overwritten", async ({ browser, baseURL }) => {
		// The other order: the pad's script, then the stub's. Only the stub's guard keeps this pad, so this fails without it.
		// eslint-disable-next-line no-restricted-syntax -- a context of its own, to set the scripts' order.
		const context = await browser.newContext({ baseURL });
		await context.addInitScript(ownPad);
		await hideGamepads(context);
		const page = await context.newPage();
		await bootGame(page, 'pad-stub-first', 'renderer=none');
		await expect.poll(async () => (await input(page)).device).toBe('gamepad');
		await context.close();
	});
});
