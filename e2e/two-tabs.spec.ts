import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { bootGame, gotoGame, type GameHook } from './game';

/** #406: a second tab left open on an older state of the kingdom must not write it over the newer save. */

type Hook = GameHook & {
	tick: number;
	paused: boolean;
	awaitingContinue: number | null;
	staleSave: boolean;
	ctx: { entities: { player: { controllable: boolean } } };
};
type Pad = { buttons: { pressed: boolean }[] };

const MEDIA = 'docs/pr-media/406';
/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test e2e/two-tabs.spec.ts`. */
const capture = (page: Page, path: string) => (process.env.CAPTURE === '1' ? page.screenshot({ path }).then(() => undefined) : Promise.resolve());
/** The save and the notice are what's under test, so skip WebGL unless capturing PR shots. */
const QUERY = process.env.CAPTURE === '1' ? '' : '&renderer=none';
/** The notice's button ignores presses for half a second after it appears. */
const ARMED_MS = 600;

// Every test boots two pages and most play a generation.
test.beforeEach(() => test.slow());

const stored = (page: Page, kingdom: string) =>
	page.evaluate((k) => {
		const save = JSON.parse(localStorage.getItem(`ana:kingdom:${k}`)!) as { bank: number; generation: number };
		return { bank: save.bank, generation: save.generation };
	}, kingdom);
const live = (page: Page) => page.evaluate(() => ({ bank: window.__game!.bank, generation: window.__game!.generation, pouch: window.__game!.pouch }));
const tick = (page: Page) => page.evaluate(() => (window.__game as unknown as Hook).tick);
const ready = (page: Page) => page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
const notice = (page: Page) => page.getByRole('alertdialog', { name: 'This kingdom is open in another tab' });
const loadButton = (page: Page) => notice(page).getByRole('button', { name: 'Load the newer save' });

/** Load the kingdom from its save, as a player's tab does (no ?fresh, which would wipe it again on a reload). */
async function open(page: Page, kingdom: string): Promise<Page> {
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${QUERY}`);
	await ready(page);
	return page;
}

/** Counts the page's loads from here on. */
function countLoads(page: Page): () => number {
	let loads = 0;
	page.on('load', () => loads++);
	return () => loads;
}

/**
 * At least `value` coins in the pouch. It can be more: the pouch an old tab saved as it hid is left where
 * its heir stood, and the heir of the next tab to load may walk into it.
 */
async function fillPouch(page: Page, value: number): Promise<void> {
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.evaluate((v) => window.__game!.do('dropLoot', v), value);
	await page.waitForFunction((v) => window.__game!.pouch >= v, value);
}

/** Bank the pouch and return what storage holds after it. */
async function bank(page: Page, kingdom: string, atLeast: number): Promise<{ bank: number; generation: number }> {
	const before = (await live(page)).bank;
	await fillPouch(page, atLeast);
	await page.evaluate(() => window.__game!.do('bank'));
	const after = await stored(page, kingdom);
	expect(after.bank).toBeGreaterThanOrEqual(before + atLeast);
	return after;
}

/** What a closing tab sends before it goes: the systems' last chance to save. */
async function closeTab(page: Page): Promise<void> {
	await page.evaluate(() => {
		document.dispatchEvent(new Event('visibilitychange'));
		window.dispatchEvent(new Event('pagehide'));
	});
	await page.close();
}

/** Fall, and continue as the next heir. */
async function advance(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(
		(gen) => {
			const g = window.__game as unknown as Hook;
			if (g.awaitingContinue) g.do('continueRun');
			return g.generation === gen && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
		},
		generation,
		{ timeout: 20_000 },
	);
}

/** Tab A carrying 5 coins, then tab B on the same kingdom with 12 or more banked and generation 2. */
async function oldTabAndNewer(context: BrowserContext, a: Page, kingdom: string, before?: string): Promise<{ b: Page; newer: { bank: number; generation: number } }> {
	await bootGame(a, kingdom, QUERY.slice(1));
	await open(a, kingdom);
	await fillPouch(a, 5);
	// The old tab while it still holds the newest save, which is all main ever shows.
	if (before) await capture(a, before);
	const b = await open(await context.newPage(), kingdom);
	await bank(b, kingdom, 12);
	await advance(b, 2);
	const newer = await stored(b, kingdom);
	expect(newer.generation).toBe(2);
	await expect(notice(a)).toBeVisible();
	return { b, newer };
}

test('two tabs left alone on one kingdom both stay up, and opening the second writes nothing', async ({ context, page: a }) => {
	await bootGame(a, 'tabs-idle', QUERY.slice(1));
	await open(a, 'tabs-idle');
	const raw = () => a.evaluate(() => localStorage.getItem('ana:kingdom:tabs-idle'));
	const before = await raw();
	const b = await context.newPage();
	const loads = [countLoads(a), countLoads(b)];
	await open(b, 'tabs-idle');
	const ticks = [await tick(a), await tick(b)];

	await a.waitForTimeout(5000);
	expect([loads[0](), loads[1]()]).toEqual([0, 1]);
	expect(await raw()).toBe(before);
	await expect(notice(a)).toBeHidden();
	await expect(notice(b)).toBeHidden();
	expect(await tick(a)).toBeGreaterThan(ticks[0]);
	expect(await tick(b)).toBeGreaterThan(ticks[1]);
});

test('an old tab stops behind a notice, and closing it with coins in its pouch leaves the newer save alone', async ({ context, page: a }) => {
	const errors: string[] = [];
	a.on('pageerror', (e) => errors.push(e.message));
	const loadsA = countLoads(a);
	const { b, newer } = await oldTabAndNewer(context, a, 'tabs-close', `${MEDIA}/old-tab-before.png`);
	const loadsB = countLoads(b);
	await capture(a, `${MEDIA}/notice.png`);
	expect(await live(a)).toEqual({ bank: 0, generation: 1, pouch: 5 });
	expect(await a.evaluate(() => (window.__game as unknown as Hook).staleSave)).toBe(true);
	await expect(loadButton(a)).toBeFocused();

	// The run behind the notice can't be saved, so it doesn't go on: no steps, and Esc neither closes the notice nor opens the menu.
	const frozen = await tick(a);
	await a.keyboard.press('Escape');
	await a.keyboard.press('Escape');
	await a.keyboard.press('KeyW');
	// Left alone for a while, nothing reloads and the newer tab plays on with no notice.
	const playing = await tick(b);
	await a.waitForTimeout(4000);
	expect(await tick(a)).toBe(frozen);
	expect(await a.evaluate(() => (window.__game as unknown as Hook).paused)).toBe(true);
	await expect(notice(a)).toBeVisible();
	await expect(a.locator('#settings-menu')).toBeHidden();
	await expect(notice(b)).toBeHidden();
	expect(await tick(b)).toBeGreaterThan(playing);
	// A's two loads are the test's own: the fresh boot and the open from the save.
	expect([loadsA(), loadsB()]).toEqual([2, 0]);

	await closeTab(a);
	expect(await stored(b, 'tabs-close')).toEqual(newer);

	// The newer tab still saves.
	await bank(b, 'tabs-close', 3);
	expect(errors).toEqual([]);
});

test('Enter on the notice loads the newer kingdom, and playing on there makes the other tab the old one', async ({ context, page: a }) => {
	const { b, newer } = await oldTabAndNewer(context, a, 'tabs-load');
	const loadsA = countLoads(a);
	await expect(loadButton(a)).toBeFocused();
	await a.waitForTimeout(ARMED_MS);
	await Promise.all([a.waitForEvent('load'), a.keyboard.press('Enter')]);
	await ready(a);
	await expect(notice(a)).toBeHidden();
	expect(await live(a)).toMatchObject(newer);

	const played = await bank(a, 'tabs-load', 4);
	expect(played.generation).toBe(2);
	await expect(notice(b)).toBeVisible();
	await expect(notice(a)).toBeHidden();

	// The two have settled: one plays, one waits, and neither loads again by itself.
	const loadsB = countLoads(b);
	await a.waitForTimeout(3000);
	expect([loadsA(), loadsB()]).toEqual([1, 0]);
	await closeTab(b);
	expect(await stored(a, 'tabs-load')).toEqual(played);
});

test('the notice fits at 200% text on a small window, and a click loads the newer save', async ({ context, page: a }) => {
	await a.setViewportSize({ width: 960, height: 540 });
	await bootGame(a, 'tabs-text', QUERY.slice(1));
	await a.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
	const { newer } = await oldTabAndNewer(context, a, 'tabs-text');
	await capture(a, `${MEDIA}/notice-960-200.png`);

	const box = (await notice(a).boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.y).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(960);
	expect(box.y + box.height).toBeLessThanOrEqual(540);
	expect(await notice(a).evaluate((n) => getComputedStyle(n).fontSize)).toBe('32px');
	// Everything in it can be read without scrolling.
	expect(await notice(a).evaluate((n) => n.scrollHeight <= n.clientHeight)).toBe(true);

	await a.waitForTimeout(ARMED_MS);
	await Promise.all([a.waitForEvent('load'), loadButton(a).click()]);
	await ready(a);
	expect(await live(a)).toMatchObject(newer);
});

test('A on a gamepad presses the button, but not an A already held as the notice appears', async ({ context, page: a }) => {
	await context.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	/** Set A and let two frames pass, so the notice's poll sees it however slow the frames are. */
	const setA = (pressed: boolean) =>
		a.evaluate(
			(p) =>
				new Promise((done) => {
					(window as unknown as { __pad: Pad }).__pad.buttons[0].pressed = p;
					requestAnimationFrame(() => requestAnimationFrame(done));
				}),
			pressed,
		);
	await bootGame(a, 'tabs-pad', QUERY.slice(1));
	await open(a, 'tabs-pad');
	const b = await open(await context.newPage(), 'tabs-pad');
	// The player is holding A (attack) in tab A when the other tab saves.
	await setA(true);
	const newer = await bank(b, 'tabs-pad', 12);
	await expect(notice(a)).toBeVisible();
	const loads = countLoads(a);
	await a.waitForTimeout(ARMED_MS);
	await setA(true);
	expect(loads()).toBe(0);
	await expect(notice(a)).toBeVisible();

	await setA(false);
	await Promise.all([a.waitForEvent('load'), a.evaluate(() => void ((window as unknown as { __pad: Pad }).__pad.buttons[0].pressed = true))]);
	await ready(a);
	expect(await live(a)).toMatchObject(newer);
});

test('a new kingdom started in one tab is not undone by the old tab closing', async ({ context, page: a }) => {
	const { b } = await oldTabAndNewer(context, a, 'tabs-erase');

	await b.keyboard.press('Escape');
	await b.locator('#kingdom-new').click();
	await b.waitForTimeout(600);
	await Promise.all([b.waitForEvent('load'), b.locator('#kingdom-erase').click()]);
	await ready(b);
	expect(await live(b)).toMatchObject({ bank: 0, generation: 1 });
	// Tab A's kingdom is also at generation 1 with nothing banked, so tell the two apart by the seed Erase rolled.
	const seed = () => b.evaluate(() => (JSON.parse(localStorage.getItem('ana:kingdom:tabs-erase')!) as { seed: number }).seed);
	const rolled = await seed();
	expect(rolled).not.toBe(1);

	await closeTab(a);
	expect(await seed()).toBe(rolled);
	expect(await stored(b, 'tabs-erase')).toEqual({ bank: 0, generation: 1 });
	// The new kingdom is still the one a reload finds.
	await b.reload();
	await ready(b);
	expect(await seed()).toBe(rolled);
	expect(await live(b)).toMatchObject({ bank: 0, generation: 1 });
});

test('a stamped save the game cannot load is started over once, not reloaded for ever', async ({ page }) => {
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('seeded')) localStorage.setItem('ana:kingdom:tabs-broken', JSON.stringify({ version: 1, kingdomId: 'tabs-broken', seed: 1, generation: 4, bank: 9, rev: 5, guardians: null }));
		sessionStorage.setItem('seeded', '1');
	});
	const loads = countLoads(page);
	await open(page, 'tabs-broken');
	expect(await live(page)).toMatchObject({ bank: 0, generation: 1 });
	await bank(page, 'tabs-broken', 3);
	await page.waitForTimeout(2000);
	expect(loads()).toBe(1);
	await expect(notice(page)).toBeHidden();
});
