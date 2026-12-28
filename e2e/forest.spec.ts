import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, smallWindow, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

/** Run a snippet against the live game. `g` is window.__game with ctx loosely typed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const FOREST = [
	'forest-edge',
	'bramble-path',
	'ember-hollow',
	'mossy-bridge',
	'woodcutter-camp',
	'fallen-oak',
	'swarm-hive',
	'mushroom-ring',
	'hunter-blind',
	'sunken-path',
	'old-shrine',
	'thorn-maze',
	'stag-approach',
	'guardian-glade',
	'seal-stone',
];

/** Fails the test on any uncaught page error. */
function trackErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	return errors;
}

test('every forest stub builds', async ({ page }) => {
	// Filled rooms take a second or two each to build and draw under software GL.
	test.setTimeout(90_000);
	const errors = trackErrors(page);
	await smallWindow(page);
	await bootGame(page, 'forest-stubs');
	for (const id of FOREST) {
		await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(id);
	}
	expect(errors).toEqual([]);
});

test('the back alley gate leads into the forest', async ({ page }) => {
	const errors = trackErrors(page);
	await bootGame(page, 'forest-gate', 'room=back-alley');
	// The gate is on the north wall (z=-4) at x=-6. Stand just inside it and walk north.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: -6, y: 0, z: -2.6 }));
	await page.evaluate(() => window.__game!.move(0, -1));
	await page.waitForFunction(() => window.__game?.currentRoom === 'forest-edge');
	await page.evaluate(() => window.__game!.move(0, 0));
	expect(errors).toEqual([]);
});

test('the woodcutter shortcut is barricaded in base', async ({ page }) => {
	const errors = trackErrors(page);
	await bootGame(page, 'forest-shortcut', 'room=forest-edge');
	// The shortcut is forest-edge's north door (wall at z=-8): walking into it goes nowhere.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: -6.6 }));
	await page.evaluate(() => window.__game!.move(0, -1));
	await page.waitForTimeout(1500);
	await page.evaluate(() => window.__game!.move(0, 0));
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('forest-edge');
	expect(errors).toEqual([]);
});
