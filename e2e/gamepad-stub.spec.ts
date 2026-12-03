import { expect, test, type Page } from '@playwright/test';
import { bootGame, gotoGame, type GameHook } from './game';

type Hook = GameHook & { menuTab: string | null; ctx: { input: { device: string; move(): { x: number; y: number } } } };
type DeskPad = { axes: number[] };
const input = (page: Page) =>
	page.evaluate(() => {
		const input = (window.__game as unknown as Hook).ctx.input;
		return { device: input.device, move: input.move(), pads: navigator.getGamepads().length };
	});
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Stands in for a pad on the desk: on the prototype, where the browser's own `getGamepads` is, stick right and A down. */
async function realPad(page: Page): Promise<void> {
	await page.addInitScript(() => {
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
	test('the pad reaches a page loaded with a bare page.goto', async ({ page }) => {
		await realPad(page);
		// The one bare page.goto in the suite: it shows what the other tests are spared.
		await page.goto('/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-bare');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await expect.poll(async () => (await input(page)).device).toBe('gamepad');
		expect((await input(page)).move.x).toBe(1);
		// And it works the menu: right on the stick turns Family to Map (#452).
		expect(await steerFromFamily(page)).toBe('map');
	});

	for (const [name, open] of [
		['bootGame', (page: Page) => bootGame(page, 'pad-stub-boot', 'renderer=none')],
		['gotoGame', (page: Page) => gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=pad-stub-goto')],
	] as const) {
		test(`${name} hides it, on the first load and on a reload`, async ({ page }) => {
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

		// As the older pad tests do it: their own getGamepads, set before the load.
		const other = await page.context().newPage();
		await other.addInitScript(() => {
			const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }));
			const pad = { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
			Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
		});
		await bootGame(other, 'pad-stub-before', 'renderer=none');
		await expect.poll(async () => (await input(other)).device).toBe('gamepad');
	});
});
