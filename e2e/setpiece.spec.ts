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

	async function twoHeirs(page: Page, query = ''): Promise<void> {
		await bootGame(page, `setpiece-family-${query || 'webgl'}`, query);
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await page.waitForFunction(() => window.__game!.generation === 2);
		if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue !== null)) {
			await page.evaluate(() => window.__game!.do('continueRun'));
		}
	}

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

	test('keep the placeholders without a renderer', async ({ page }) => {
		await twoHeirs(page, 'renderer=none');
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		await expect.poll(() => page.evaluate(() => document.querySelectorAll('svg.family-portrait').length)).toBe(2);
		expect(await painted(page)).toBe(0);
	});
});
