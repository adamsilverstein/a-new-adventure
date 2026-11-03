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
