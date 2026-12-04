import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** #422: hiding the page pauses the game, and the player comes back to the pause menu. */

type Hook = GameHook & {
	tick: number;
	paused: boolean;
	menuTab: string | null;
	awaitingContinue: number | null;
	cinematic: string | null;
	enemies: { id: string; hp: number }[];
	hud: { card: boolean; cardsShown: number; prompt: string };
	emit(type: string, payload: unknown): void;
	ctx: { entities: { player: { controllable: boolean } } };
};

const controllable = (page: Page) => page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
const hook = <T>(page: Page, pick: string) => page.evaluate((p) => (window.__game as unknown as Record<string, T>)[p], pick);
const paused = (page: Page) => hook<boolean>(page, 'paused');
const tick = (page: Page) => hook<number>(page, 'tick');
const menu = (page: Page) => page.locator('#settings-menu');
const resume = (page: Page) => page.locator('#menu-resume');

/**
 * Hide or show the page as far as scripts can tell, as audio-lifecycle.spec.ts does: headless Chromium
 * has no real way to background a tab. Frames keep coming while "hidden", so a game that failed to
 * pause would run on and these tests would see its ticks.
 */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
	await page.evaluate((h) => {
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
		Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
	}, hidden);
}

/** Hide the page, stay away for a while, and come back. */
async function away(page: Page, ms = 400): Promise<void> {
	await setHidden(page, true);
	await page.waitForTimeout(ms);
	await setHidden(page, false);
}

/** No fixed step runs over `ms` of real time. */
async function expectFrozen(page: Page, ms = 400): Promise<void> {
	const before = await tick(page);
	await page.waitForTimeout(ms);
	expect(await tick(page)).toBe(before);
}

async function pressResume(page: Page): Promise<void> {
	await resume(page).click();
	await expect.poll(() => paused(page)).toBe(false);
	await expect(menu(page)).toBeHidden();
}

/** Boot with the generation card and the Continue prompt, which `skipIntro` leaves out, then fall and wait for the next heir's card. */
async function fallToCard(page: Page, kingdom: string): Promise<void> {
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('run:started'));
	await page.waitForFunction(() => !(window.__game as unknown as Hook).hud.card);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => (window.__game as unknown as Hook).hud.card, undefined, { timeout: 20_000 });
}

test('hiding the page mid-fight pauses, and play resumes only on Resume', async ({ page }) => {
	await bootGame(page, 'pause-hidden-fight', 'renderer=none');
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	await expect.poll(async () => (await hook<Hook['enemies']>(page, 'enemies')).length).toBe(1);
	const hearts = await page.evaluate(() => window.__game!.hearts.hearts);

	await setHidden(page, true);
	expect(await paused(page)).toBe(true);
	// Hidden: nothing steps, so the rusher never reaches the heir.
	await expectFrozen(page);

	await setHidden(page, false);
	// Back on the page: the menu, on Settings with Resume focused, and still no steps.
	await expect(menu(page)).toBeVisible();
	await expect(resume(page)).toBeFocused();
	expect(await hook<string | null>(page, 'menuTab')).toBe('settings');
	await expectFrozen(page);
	expect(await page.evaluate(() => window.__game!.hearts.hearts)).toBe(hearts);
	expect(await hook<Hook['enemies']>(page, 'enemies')).toHaveLength(1);

	const before = await tick(page);
	await pressResume(page);
	await expect.poll(() => tick(page)).toBeGreaterThan(before);
	const events = await page.evaluate(() => window.__game!.events);
	expect(events.filter((e) => e === 'game:paused')).toHaveLength(1);
	expect(events.filter((e) => e === 'game:resumed')).toHaveLength(1);
});

test('hiding the page with the menu already open leaves it as it was', async ({ page }) => {
	await bootGame(page, 'pause-hidden-open', 'renderer=none');
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await away(page);
	expect(await hook<string | null>(page, 'menuTab')).toBe('map');
	expect((await page.evaluate(() => window.__game!.events)).filter((e) => e === 'game:paused')).toHaveLength(1);
	await pressResume(page);
});

test('hiding the page while the closing press is still held brings the menu back', async ({ page }) => {
	await bootGame(page, 'pause-hidden-resuming', 'renderer=none');
	await page.evaluate(() => window.__game!.do('openMenu'));
	await resume(page).focus();
	// Enter clicks Resume on keydown; the game stays frozen until it is let go (#214).
	await page.keyboard.down('Enter');
	await expect(menu(page)).toBeHidden();
	expect(await paused(page)).toBe(true);

	await setHidden(page, true);
	await page.keyboard.up('Enter');
	await page.waitForTimeout(200);
	await setHidden(page, false);

	await expect(menu(page)).toBeVisible();
	expect(await paused(page)).toBe(true);
	await expectFrozen(page);
	// The held Enter never reached the heir.
	expect(await page.evaluate(() => window.__game!.events)).not.toContain('player:interact');
	await pressResume(page);
});

test('a hide in the same task as the menu closing is not lost', async ({ page }) => {
	await bootGame(page, 'pause-hidden-closing', 'renderer=none');
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	// The dialog's close event comes a task after close(): the hide lands in between.
	await page.evaluate(() => {
		window.__game!.do('closeMenu');
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
		Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
	});
	await page.waitForTimeout(300);
	expect(await paused(page)).toBe(true);
	await expectFrozen(page);

	await setHidden(page, false);
	await expect(menu(page)).toBeVisible();
	await expect(resume(page)).toBeFocused();
	expect(await hook<string | null>(page, 'menuTab')).toBe('settings');
	expect(await paused(page)).toBe(true);
	// The late close event did not start a resume behind the open menu.
	await expectFrozen(page);
	const events = await page.evaluate(() => window.__game!.events);
	expect(events.filter((e) => e === 'screen:opened')).toHaveLength(1);
	expect(events.filter((e) => e === 'screen:closed')).toHaveLength(1);
	await pressResume(page);
});

test('hidden during the generation card: the card waits behind the menu, then runs on', async ({ page }) => {
	await fallToCard(page, 'pause-hidden-card');

	// Away for longer than the card's 2 s (4 s with a chronicle line).
	await away(page, 4500);
	await expect(menu(page)).toBeVisible();
	const hud = await hook<Hook['hud']>(page, 'hud');
	expect(hud.card).toBe(true);
	expect(hud.prompt).not.toBe('shown');
	expect(await hook<number | null>(page, 'awaitingContinue')).toBe(2);

	await pressResume(page);
	// Nothing skipped: the card finishes and the prompt follows it. Nothing stuck: Interact starts the run.
	await expect.poll(async () => (await hook<Hook['hud']>(page, 'hud')).prompt, { timeout: 15_000 }).toBe('shown');
	// One card for the founder and one for this heir: the pause did not show it again.
	expect((await hook<Hook['hud']>(page, 'hud')).cardsShown).toBe(2);
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.generation === 2 && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
	});
	await expect.poll(() => controllable(page)).toBe(true);
});

test('hidden at the Continue prompt: the prompt waits, and the Enter that resumes does not confirm it', async ({ page }) => {
	await fallToCard(page, 'pause-hidden-prompt');
	await expect.poll(async () => (await hook<Hook['hud']>(page, 'hud')).prompt, { timeout: 15_000 }).toBe('shown');

	await away(page, 1000);
	await expect(menu(page)).toBeVisible();
	expect((await hook<Hook['hud']>(page, 'hud')).prompt).toBe('shown');

	// Enter is an Interact key, and Interact confirms the prompt: the press that clicks Resume must not.
	await resume(page).focus();
	await page.keyboard.press('Enter');
	await expect.poll(() => paused(page)).toBe(false);
	await page.waitForTimeout(300);
	expect((await hook<Hook['hud']>(page, 'hud')).prompt).toBe('shown');
	expect(await hook<number | null>(page, 'awaitingContinue')).toBe(2);

	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.generation === 2 && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
	});
});

test('hidden during a cinematic: the shot holds behind the menu and ends after Resume', async ({ page }) => {
	await bootGame(page, 'pause-hidden-cinematic', 'renderer=none');
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	// The request and the hide in one task, so a starved runner cannot let the 600 ms shot end before the page hides.
	const shot = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.emit('cinematic:request', { id: 'pause-hidden', focus: { x: 0, y: 0, z: 0 }, distance: 6, pushMs: 200, holdMs: 400, skipAfterMs: 0 });
		const started = g.cinematic;
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
		Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
		return started;
	});
	expect(shot).toBe('pause-hidden');

	// Away for longer than the whole shot.
	await page.waitForTimeout(1500);
	await setHidden(page, false);
	await expect(menu(page)).toBeVisible();
	expect(await hook<string | null>(page, 'cinematic')).toBe('pause-hidden');
	expect(await page.evaluate(() => window.__game!.events)).not.toContain('cinematic:ended');

	// Enter is a skip press too: resuming with it must not skip the shot.
	await resume(page).focus();
	await page.keyboard.press('Enter');
	await expect.poll(() => paused(page)).toBe(false);
	expect(await hook<string | null>(page, 'cinematic')).toBe('pause-hidden');
	await expect.poll(() => hook<string | null>(page, 'cinematic'), { timeout: 15_000 }).toBeNull();
	expect(await page.evaluate(() => window.__game!.events)).toContain('cinematic:ended');
	expect(await controllable(page)).toBe(true);
});

test('the saves that run on hide still run', async ({ page }) => {
	const kingdom = 'pause-hidden-saves';
	await bootGame(page, kingdom, 'renderer=none');
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.evaluate(() => window.__game!.do('dropLoot', 5));
	await page.waitForFunction(() => window.__game!.pouch >= 5);
	const carried = () =>
		page.evaluate((k) => {
			const save = JSON.parse(localStorage.getItem(`ana:kingdom:${k}`)!) as { systems: { loot?: { carried: { coins: number } | null } } };
			return save.systems.loot?.carried?.coins ?? 0;
		}, kingdom);
	// The pouch is only in memory until something saves it.
	expect(await carried()).toBe(0);

	// Which keys storage is written under from here on.
	await page.evaluate(() => {
		const written: string[] = [];
		const setItem = Storage.prototype.setItem;
		Storage.prototype.setItem = function (key: string, value: string) {
			written.push(key);
			setItem.call(this, key, value);
		};
		(window as unknown as { written: string[] }).written = written;
	});
	await setHidden(page, true);
	const written = await page.evaluate(() => [...(window as unknown as { written: string[] }).written]);
	expect(await paused(page)).toBe(true);
	// loot/ and generation/ save the kingdom (the pouch carried, the run so far); telemetry/ saves its own key.
	expect(written).toContain(`ana:kingdom:${kingdom}`);
	expect(written).toContain('ana:telemetry');
	expect(await carried()).toBeGreaterThanOrEqual(5);
	await setHidden(page, false);
	await pressResume(page);
});

test('the newer-save notice keeps the screen when the page hides', async ({ page }) => {
	await bootGame(page, 'pause-hidden-stale', 'renderer=none');
	await page.evaluate(() => (window.__game as unknown as Hook).emit('kingdom:stale', { kingdomId: 'pause-hidden-stale' }));
	await expect(page.locator('#stale-notice')).toBeVisible();
	await away(page);
	await expect(page.locator('#stale-notice')).toBeVisible();
	await expect(menu(page)).toBeHidden();
	expect(await paused(page)).toBe(true);
});
