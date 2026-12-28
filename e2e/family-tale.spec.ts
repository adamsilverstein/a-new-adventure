import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** The river seal breaks, and the heir tells the family by the fire (#803). */
type Hook = GameHook & {
	kingdom: KingdomSave;
	player: { interactTarget: string | null; cinematic: string | null };
	playerPosition: { x: number; z: number };
	home: { phase: string; seconds: number; untold: boolean; closeAt: number | null };
	paused: boolean;
	ctx: { run: { pouch: number }; kingdom: { update(fn: (k: KingdomSave) => void): void }; bus: { emit(type: string, payload: object): void }; entities: { player: { teleport(p: object): void }; interactables: { get(id: string): { interact(): void } | undefined } } };
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const phase = (page: Page) => game(page, (g) => g.home.phase);
const line = (page: Page) => page.locator('.home-fire-line');
/** The scene has run long enough, on the game's clock, for a press to count. */
const after = (page: Page, seconds: number) => expect.poll(() => game(page, (g) => g.home.seconds), { timeout: 30_000 }).toBeGreaterThan(seconds);

/** Before the seal with the toll paid, a pouch, a family of three and a wound. */
async function atTheSeal(page: Page, kingdom: string, query = 'renderer=none'): Promise<string[]> {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	await bootGame(page, kingdom, query);
	await game(page, (g) => {
		g.ctx.kingdom.update((k) => {
			k.generation = 3;
			k.heir = { ...k.heir, name: 'Della', generation: 3 };
			const fell = (generation: number, heirName: string, coinsBanked: number) => ({ generation, heirName, cause: 'died' as const, roomId: 'weir', coinsBanked, coinsLost: 0 });
			k.history.push(fell(1, 'Aldric', 40), fell(2, 'Bryn', 0));
			k.guardians.troll = { met: [3], fought: 0, spared: 0, slain: 0, paid: 1, gifted: true, lastOutcome: 'paid', disposition: 'friendly', deeds: [{ generation: 3, heirName: 'Della', outcome: 'paid' }] };
			// guardian/'s own note that this heir has settled with him, which opens the seal.
			Object.assign((k.systems.guardian ??= {}) as object, { resolved: { troll: { generation: 3, outcome: 'paid' } } });
		});
		g.do('enterRoom', 'river-seal');
		g.ctx.run.pouch = 37;
		g.do('damagePlayer', 1);
	});
	return errors;
}

/** Break the seal, and skip its shot as soon as that can be done. */
async function breakSeal(page: Page): Promise<void> {
	await game(page, (g) => g.ctx.entities.interactables.get('seal:river-seal')!.interact());
	await expect.poll(() => game(page, (g) => g.kingdom.seals['river-seal']?.broken)).toBe(true);
	await expect(async () => {
		await page.keyboard.press('KeyE');
		expect(await phase(page)).toBe('telling');
	}).toPass({ timeout: 20_000 });
}

const home = (page: Page) => game(page, (g) => ({ room: g.currentRoom, phase: g.home.phase, untold: g.home.untold, pouch: g.ctx.run.pouch, generation: g.kingdom.generation, cinematic: g.player.cinematic, full: g.hearts.hearts === g.hearts.max }));
const HOME = { room: 'village', phase: 'away', untold: false, pouch: 37, generation: 3, cinematic: null, full: true };

test('the seal leads to the fire: one press to the last picture, a second home, whole and with the pouch', async ({ page }) => {
	const errors = await atTheSeal(page, 'tale-keys');
	await breakSeal(page);
	await expect(line(page)).toHaveText('The river seal is broken. That evening, Della told it from the beginning.');
	await after(page, 1);
	await page.keyboard.press('KeyE');
	await expect(line(page)).toContainText('Three heirs, one fire.');
	expect(await phase(page)).toBe('telling');
	await after(page, (await game(page, (g) => g.home.closeAt!)) + 1);
	await page.keyboard.press('KeyE');
	await expect.poll(() => home(page)).toEqual(HOME);
	// The press that ended it asks nothing at the door.
	await page.waitForTimeout(400);
	expect(await phase(page)).toBe('away');
	await expect(page.locator('#home-ask')).toBeHidden();
	expect(errors).toEqual([]);
});

test('waits while paused and in a hidden tab, and a reload in the middle asks again at the door', async ({ page }) => {
	const errors = await atTheSeal(page, 'tale-reload');
	await breakSeal(page);
	await after(page, 1);
	await page.keyboard.press('Escape');
	await expect.poll(() => game(page, (g) => g.paused)).toBe(true);
	const at = await game(page, (g) => g.home.seconds);
	await page.waitForTimeout(700);
	expect(await game(page, (g) => g.home.seconds)).toBe(at);
	await page.keyboard.press('Escape');
	await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	const hidden = await game(page, (g) => g.home.seconds);
	await page.waitForTimeout(700);
	expect(await game(page, (g) => g.home.seconds) - hidden).toBeLessThan(0.2);

	await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=tale-reload');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom === 'village');
	expect(await game(page, (g) => g.home.untold)).toBe(true);
	await game(page, (g) => g.ctx.entities.player.teleport({ x: -7.35, y: 0, z: -3.3 }));
	await expect.poll(() => game(page, (g) => g.player.interactTarget)).toBe('village:tell');
	await page.keyboard.press('KeyE');
	await expect.poll(() => phase(page)).toBe('telling');
	expect(errors).toEqual([]);
});

test('a pad can press on through it', async ({ page }) => {
	await atTheSeal(page, 'tale-pad');
	await breakSeal(page);
	const pad = (...down: number[]) =>
		page.evaluate((held) => {
			const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), touched: false, value: held.includes(i) ? 1 : 0 }));
			(navigator as unknown as { getGamepads: () => unknown[] }).getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons }];
		}, down);
	await pad();
	await after(page, 1);
	await pad(2);
	await expect(line(page)).toContainText('one fire.');
	await pad();
	await after(page, (await game(page, (g) => g.home.closeAt!)) + 1);
	await pad(2);
	await expect.poll(() => home(page)).toEqual(HOME);
});

test.describe('on the smallest phone at 200% text', () => {
	test.use({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });

	test('taps anywhere go through it, and every line is in view', async ({ page }) => {
		await atTheSeal(page, 'tale-touch');
		await game(page, (g) => g.do('setSettings', { textScale: 2 }));
		await breakSeal(page);
		await expect(line(page)).toBeInViewport({ ratio: 1 });
		await after(page, 1);
		// On the picture, then on the words where the stick would be.
		await page.touchscreen.tap(460, 120);
		await expect(line(page)).toContainText('one fire.');
		await expect(line(page)).toBeInViewport({ ratio: 1 });
		await after(page, (await game(page, (g) => g.home.closeAt!)) + 1);
		await page.touchscreen.tap(90, 270);
		await expect.poll(() => home(page)).toEqual(HOME);
	});
});
