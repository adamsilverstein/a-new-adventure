import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type SetPiece = { mode: 'card' | 'chest' | null; loaded: boolean; painted: boolean };
const setPiece = (page: Page) => page.evaluate(() => (window.__game as unknown as { setPiece: SetPiece }).setPiece);
const marker = (page: Page) => page.evaluate(() => document.documentElement.dataset.setpiece ?? null);
const emit = (page: Page, type: string, id: string) =>
	page.evaluate(([t, i]) => (window.__game as unknown as { emit(t: string, p: object): void }).emit(t!, { id: i }), [type, id]);

test('the generation card is painted, and play is not', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto('/?seed=1&fresh=1&kingdom=setpiece-card');
	await page.waitForFunction(() => (window.__game as unknown as { setPiece?: SetPiece } | undefined)?.setPiece?.painted === true);
	expect(await setPiece(page)).toEqual({ mode: 'card', loaded: true, painted: true });
	await expect.poll(() => marker(page)).toBe('card');
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	await expect.poll(() => setPiece(page)).toEqual({ mode: null, loaded: true, painted: false });
	await expect.poll(() => marker(page)).toBeNull();
	expect(errors).toEqual([]);
});

test('only the chest cinematics are painted', async ({ page }) => {
	await bootGame(page, 'setpiece-chest');
	// The painter loads in its own chunk after boot; a loaded runner can take a while.
	await page.waitForFunction(() => (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await emit(page, 'cinematic:started', 'stash-open:kneel');
	expect(await setPiece(page)).toEqual({ mode: 'chest', loaded: true, painted: true });
	await expect.poll(() => marker(page)).toBe('chest');
	await emit(page, 'cinematic:ended', 'stash-open:kneel');
	expect((await setPiece(page)).mode).toBeNull();
	await expect.poll(() => marker(page)).toBeNull();
	await emit(page, 'cinematic:started', 'seal-break:kneel');
	expect((await setPiece(page)).mode).toBeNull();
	await emit(page, 'cinematic:ended', 'seal-break:kneel');
});

test('without a renderer there are no set pieces to paint', async ({ page }) => {
	await bootGame(page, 'setpiece-none', 'renderer=none');
	expect(await page.evaluate(() => 'setPiece' in (window.__game as object))).toBe(false);
});

test.describe('family tree portraits', () => {
	type Stats = { painted: number; cached: number };
	const stats = (page: Page) => page.evaluate(() => (window.__game as unknown as { familyPortraits: Stats }).familyPortraits);
	const painted = (page: Page) => page.evaluate(() => document.querySelectorAll('.family-portrait-painted').length);

	async function heirs(page: Page, count: number, query = ''): Promise<void> {
		await bootGame(page, `setpiece-family-${count}-${query || 'webgl'}`, query);
		for (let generation = 2; generation <= count; generation++) {
			await page.evaluate(() => window.__game!.do('nextGeneration'));
			await page.waitForFunction((n) => window.__game!.generation === n, generation);
			if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue !== null)) {
				await page.evaluate(() => window.__game!.do('continueRun'));
			}
		}
	}
	const twoHeirs = (page: Page, query = '') => heirs(page, 2, query);

	test('are painted when the tab opens, and cached for the next time', async ({ page }) => {
		await twoHeirs(page);
		expect(await stats(page)).toEqual({ painted: 0, cached: 0 });
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		await expect.poll(() => painted(page)).toBe(2);
		expect(await stats(page)).toEqual({ painted: 2, cached: 2 });
		const label = await page.evaluate(() => document.querySelector('.family-portrait-painted')!.getAttribute('aria-label'));
		expect(label).toMatch(/^Portrait of /);
		await page.evaluate(() => window.__game!.do('closeMenu'));
		await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
		// Cached portraits swap in as the tab renders, with nothing new painted.
		const reopened = await page.evaluate(() => {
			window.__game!.do('openMenu', 'family');
			return document.querySelectorAll('.family-portrait-painted').length;
		});
		expect(reopened).toBe(2);
		expect(await stats(page)).toEqual({ painted: 2, cached: 2 });
	});

	/** In the page, the moment the first portrait paints: run `action` ('close' or 'map') and return the count. */
	const atFirstPaint = (page: Page, action: 'close' | 'map') =>
		page.evaluate(
			(act) =>
				new Promise<number>((done) => {
					const g = window.__game as unknown as { familyPortraits: Stats; do(a: string): void };
					const poll = () => {
						if (g.familyPortraits.painted < 1) return void requestAnimationFrame(poll);
						if (act === 'close') g.do('closeMenu');
						else document.querySelector<HTMLElement>('[role="tab"][aria-controls="panel-map"]')!.click();
						done(g.familyPortraits.painted);
					};
					poll();
				}),
			action,
		);
	const frames = (page: Page, n: number) =>
		page.evaluate(
			(count) =>
				new Promise<void>((done) => {
					let left = count;
					const tick = () => (--left ? requestAnimationFrame(tick) : done());
					requestAnimationFrame(tick);
				}),
			n,
		);

	test('stop painting when the menu closes, so none paint during play', async ({ page }) => {
		await heirs(page, 8);
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		const atClose = await atFirstPaint(page, 'close');
		expect(atClose).toBe(1);
		await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
		// Thirty frames of play: the queue would paint one portrait a frame if it were still running.
		await frames(page, 30);
		expect((await stats(page)).painted).toBe(1);
	});

	test('stop painting when the menu switches to another tab', async ({ page }) => {
		await heirs(page, 8);
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		expect(await atFirstPaint(page, 'map')).toBe(1);
		expect(await page.evaluate(() => (window.__game as unknown as { menuTab: string }).menuTab)).toBe('map');
		await frames(page, 30);
		expect((await stats(page)).painted).toBe(1);
	});

	test('keep the placeholders without a renderer', async ({ page }) => {
		await twoHeirs(page, 'renderer=none');
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		await expect.poll(() => page.evaluate(() => document.querySelectorAll('svg.family-portrait').length)).toBe(2);
		expect(await painted(page)).toBe(0);
	});
});
