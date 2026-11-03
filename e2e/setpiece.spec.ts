import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type SetPiece = { mode: 'card' | 'chest' | null; painted: boolean };
const setPiece = (page: Page) => page.evaluate(() => (window.__game as unknown as { setPiece: SetPiece }).setPiece);
const marker = (page: Page) => page.evaluate(() => document.documentElement.dataset.setpiece ?? null);
const emit = (page: Page, type: string, id: string) =>
	page.evaluate(([t, i]) => (window.__game as unknown as { emit(t: string, p: object): void }).emit(t!, { id: i }), [type, id]);

test('the generation card is painted, and play is not', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto('/?seed=1&fresh=1&kingdom=setpiece-card');
	await page.waitForFunction(() => (window.__game as unknown as { setPiece?: SetPiece } | undefined)?.setPiece?.painted === true);
	expect(await setPiece(page)).toEqual({ mode: 'card', painted: true });
	await expect.poll(() => marker(page)).toBe('card');
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	await expect.poll(() => setPiece(page)).toEqual({ mode: null, painted: false });
	await expect.poll(() => marker(page)).toBeNull();
	expect(errors).toEqual([]);
});

test('only the chest cinematics are painted', async ({ page }) => {
	await bootGame(page, 'setpiece-chest');
	await page.waitForFunction(() => window.__game!.currentRoom !== null);
	await emit(page, 'cinematic:started', 'stash-open:kneel');
	await expect.poll(() => setPiece(page)).toEqual({ mode: 'chest', painted: true });
	await expect.poll(() => marker(page)).toBe('chest');
	await emit(page, 'cinematic:ended', 'stash-open:kneel');
	expect((await setPiece(page)).mode).toBeNull();
	await expect.poll(() => marker(page)).toBeNull();
	await emit(page, 'cinematic:started', 'guardian:seal');
	expect((await setPiece(page)).mode).toBeNull();
	await emit(page, 'cinematic:ended', 'guardian:seal');
});

test('without a renderer there are no set pieces to paint', async ({ page }) => {
	await bootGame(page, 'setpiece-none', 'renderer=none');
	expect(await page.evaluate(() => 'setPiece' in (window.__game as object))).toBe(false);
});
