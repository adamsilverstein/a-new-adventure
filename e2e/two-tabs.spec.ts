import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

/** #406: a second tab left open on an older state of the kingdom must not write it over the newer save. */

type Hook = GameHook & {
	awaitingContinue: number | null;
	staleSave: boolean;
	ctx: { entities: { player: { controllable: boolean } } };
};

const QUERY = 'renderer=none';

// Every test boots two pages and plays a generation.
test.beforeEach(() => test.slow());

const stored = (page: Page, kingdom: string) =>
	page.evaluate((k) => {
		const save = JSON.parse(localStorage.getItem(`ana:kingdom:${k}`)!) as { bank: number; generation: number };
		return { bank: save.bank, generation: save.generation };
	}, kingdom);
const live = (page: Page) => page.evaluate(() => ({ bank: window.__game!.bank, generation: window.__game!.generation, pouch: window.__game!.pouch }));

const ready = (page: Page) => page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);

/** Load the kingdom from its save, as a player's tab does (no ?fresh, which would wipe it again on a reload). */
async function open(page: Page, kingdom: string): Promise<Page> {
	await page.goto(`/?seed=1&skipIntro=1&kingdom=${kingdom}&${QUERY}`);
	await ready(page);
	return page;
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

/**
 * Put the tab behind another one, or bring it back to the front. Headless Chromium reports every page as
 * visible and keeps it stepping, so the test says which tab the player is looking at.
 */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
	await page.evaluate((h) => {
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
		document.dispatchEvent(new Event('visibilitychange'));
	}, hidden);
}

/** What a closing tab sends before it goes: the systems' last chance to save. */
async function closeTab(page: Page): Promise<void> {
	await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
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

/** Tab A carrying 5 coins and left behind, tab B on the same kingdom with 12 or more banked and generation 2. */
async function oldTabAndNewer(context: BrowserContext, a: Page, kingdom: string): Promise<{ b: Page; newer: { bank: number; generation: number } }> {
	await bootGame(a, kingdom, QUERY);
	await open(a, kingdom);
	await fillPouch(a, 5);
	await setHidden(a, true);
	const b = await open(await context.newPage(), kingdom);
	await bank(b, kingdom, 12);
	await advance(b, 2);
	const newer = await stored(b, kingdom);
	expect(newer.generation).toBe(2);
	return { b, newer };
}

test('an old tab closed with coins in its pouch leaves the newer save alone', async ({ context, page: a }) => {
	const { b, newer } = await oldTabAndNewer(context, a, 'tabs-close');
	expect(await live(a)).toEqual({ bank: 0, generation: 1, pouch: 5 });
	expect(await a.evaluate(() => (window.__game as unknown as Hook).staleSave)).toBe(true);

	await closeTab(a);
	expect(await stored(b, 'tabs-close')).toEqual(newer);

	// The newer tab still saves.
	await bank(b, 'tabs-close', 3);
});

test('an old tab brought back to the front loads the newer kingdom, and playing on in it adds to that', async ({ context, page: a }) => {
	const errors: string[] = [];
	a.on('pageerror', (e) => errors.push(e.message));
	const { b, newer } = await oldTabAndNewer(context, a, 'tabs-front');

	// The player goes back to the old tab: B hides (and saves what it carries), A comes to the front.
	await setHidden(b, true);
	await Promise.all([a.waitForEvent('load'), setHidden(a, false)]);
	await ready(a);
	expect(await live(a)).toMatchObject(newer);

	const played = await bank(a, 'tabs-front', 4);
	expect(played.generation).toBe(2);

	// B is the old tab now, and closing it must not put its own bank back.
	await closeTab(b);
	expect(await stored(a, 'tabs-front')).toEqual(played);
	expect(errors).toEqual([]);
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
