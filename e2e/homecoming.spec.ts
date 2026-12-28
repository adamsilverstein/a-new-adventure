import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { bootGame, expect, gotoGame, noPixels, test, type GameHook } from './game';

/** An heir comes home, grows old, and leaves the next one a gift (#589). */
type Hook = GameHook & {
	kingdom: KingdomSave;
	player: { interactTarget: string | null; controllable: boolean; card: boolean; cinematic: string | null };
	playerPosition: { x: number; z: number };
	press(action: string, down?: boolean): void;
	home: { phase: string; open: boolean; seconds: number };
	paused: boolean;
	setPiece?: { mode: string | null; painted: boolean; loaded: boolean };
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: { run: { pouch: number }; kingdom: { update(fn: (k: KingdomSave) => void): void }; bus: { emit(type: string, payload: object): void }; entities: { player: { teleport(p: object): void } } };
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const phase = (page: Page) => game(page, (g) => g.home.phase);
const dialog = (page: Page) => page.locator('#home-ask');

/** Bring `coins` home and walk up to the door. */
async function atTheDoor(page: Page, coins: number): Promise<void> {
	await page.evaluate((n) => {
		const g = window.__game as unknown as Hook;
		g.ctx.run.pouch = n;
		g.ctx.bus.emit('bank:request', {});
		g.ctx.entities.player.teleport({ x: -7.35, y: 0, z: -3.3 });
	}, coins);
	await expect.poll(() => game(page, (g) => [g.home.open, g.player.interactTarget])).toEqual([true, 'village:home']);
}

async function ask(page: Page): Promise<void> {
	await page.keyboard.press('KeyE');
	await expect(dialog(page)).toBeVisible();
}

/** The question answers nothing for its first half second. */
const armed = (page: Page) => page.waitForTimeout(600);

/**
 * Hold the page's clock, which the question times its half second by, so that presses land inside it however slow the
 * machine is. Call before the question is up. The game itself plays on.
 */
async function holdClock(page: Page): Promise<{ on(ms: number): Promise<void> }> {
	await page.evaluate(() => {
		const w = window as unknown as { __held: number };
		w.__held = performance.now();
		performance.now = () => w.__held;
	});
	return { on: (ms) => page.evaluate((ms) => void ((window as unknown as { __held: number }).__held += ms), ms) };
}

/** Frames drawn, each of which reads the pad: a press held for less may never be seen on a slow machine. */
const frames = (page: Page, n = 3) =>
	page.evaluate((n) => new Promise<void>((done) => {
		const tick = () => (n-- <= 0 ? done() : requestAnimationFrame(tick));
		tick();
	}), n);

/** The scene has run long enough, on the game's clock, for a press to skip it. */
const skippable = (page: Page) => expect.poll(() => game(page, (g) => g.home.seconds), { timeout: 30_000 }).toBeGreaterThan(0.9);

async function reload(page: Page, kingdom: string): Promise<void> {
	await gotoGame(page, `/?seed=1&skipIntro=1&renderer=none&kingdom=${kingdom}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

test('asks first, takes no stray press, and Esc means one more room', async ({ page }) => {
	await bootGame(page, 'home-ask', 'renderer=none');
	expect(await game(page, (g) => g.home.open)).toBe(false);
	await atTheDoor(page, 200);
	const clock = await holdClock(page);
	await ask(page);
	await expect(page.locator('#home-go')).toBeFocused();
	// The keys a player may still be hitting, at once and at the end of the half second.
	for (const ms of [0, 490]) {
		await clock.on(ms);
		for (const key of ['KeyE', 'Enter', 'Space', 'KeyJ']) await page.keyboard.press(key);
		await expect(dialog(page)).toBeVisible();
		expect(await phase(page)).toBe('asking');
	}
	await clock.on(20);
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeHidden();
	await expect.poll(() => phase(page)).toBe('away');
	expect(await game(page, (g) => ({ paused: g.paused, generation: g.generation, history: g.kingdom.history.length }))).toEqual({ paused: false, generation: 1, history: 0 });
	// Asked again only when they ask.
	await page.waitForTimeout(500);
	await expect(dialog(page)).toBeHidden();
});

test('forgets the question on a reload, and hands the shield on after one mid-scene', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'home-stay', 'renderer=none');
	await atTheDoor(page, 320);
	await ask(page);
	await reload(page, 'home-stay');
	expect(await game(page, (g) => ({ phase: g.home.phase, generation: g.generation, bank: g.bank }))).toEqual({ phase: 'away', generation: 1, bank: 320 });

	await page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: -7.35, y: 0, z: -3.3 }));
	await expect.poll(() => game(page, (g) => g.player.interactTarget)).toBe('village:home');
	await ask(page);
	await expect(page.locator('#home-ask-gift')).toContainText('two heavy blows. Small bites slip past.');
	await armed(page);
	await page.keyboard.press('ArrowRight');
	await expect(page.locator('#home-stay')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect.poll(() => phase(page)).toBe('fire');
	await expect(page.locator('.home-fire-line')).toContainText('came home');
	await reload(page, 'home-stay');
	const after = await game(page, (g) => ({ generation: g.generation, gift: g.kingdom.gift, causes: g.kingdom.history.map((h) => h.cause), age: g.kingdom.heir.look?.age }));
	expect(after).toMatchObject({ generation: 2, gift: { tier: 2, left: 2 }, causes: ['banked'], age: 'young' });

	// It turns a blow, wears, and stays worn after another reload.
	await expect(page.locator('.hud-shield-pip')).toHaveCount(2);
	await game(page, (g) => g.do('damagePlayer', 1));
	expect(await game(page, (g) => g.hearts.hearts)).toBe(3);
	await expect(page.locator('.hud-shield')).toHaveAttribute('aria-label', 'The shield can turn one more heavy blow');
	await reload(page, 'home-stay');
	expect(await game(page, (g) => g.kingdom.gift?.left)).toBe(1);
	expect(errors).toEqual([]);
});

test('at 200% text on a phone it opens on the question, with both answers in view, and up and down read the rest', async ({ page }) => {
	await page.setViewportSize({ width: 844, height: 390 });
	await bootGame(page, 'home-large', 'renderer=none');
	await game(page, (g) => g.do('setSettings', { textScale: 2 }));
	await atTheDoor(page, 370);
	await ask(page);
	for (const part of ['#home-ask-title', '#home-go', '#home-stay']) await expect(page.locator(part)).toBeInViewport({ ratio: 1 });
	await expect(page.locator('#home-go')).toBeFocused();
	await expect(dialog(page)).toHaveAttribute('data-more');
	for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
	await expect(dialog(page)).not.toHaveAttribute('data-more');
	await expect.poll(() => page.evaluate(() => {
		const row = document.querySelector('.home-ask-row')!.getBoundingClientRect();
		return document.querySelector('#home-ask-gift')!.getBoundingClientRect().bottom <= row.top + 1;
	})).toBe(true);
	await expect(page.locator('#home-go')).toBeFocused();
});

test('a pad can answer, and a button held as it appears does not', async ({ page }) => {
	await bootGame(page, 'home-pad', 'renderer=none');
	await atTheDoor(page, 200);
	// Buttons count as down only once the question is up: in play, A would dash the heir off the doorstep.
	const pad = (...down: number[]) =>
		page.evaluate((held) => {
			const asking = () => document.querySelector<HTMLDialogElement>('#home-ask')!.open || (window.__game as unknown as Hook).home.phase !== 'away';
			const buttons = () => Array.from({ length: 17 }, (_, i) => ({ pressed: asking() && held.includes(i), touched: false, value: asking() && held.includes(i) ? 1 : 0 }));
			(navigator as unknown as { getGamepads: () => unknown[] }).getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: buttons() }];
		}, down);
	await pad(0);
	await page.keyboard.press('KeyE');
	await expect(dialog(page)).toBeVisible();
	await armed(page);
	await frames(page);
	await expect(dialog(page)).toBeVisible();
	await pad();
	await frames(page);
	await pad(15);
	await expect(page.locator('#home-stay')).toBeFocused();
	await pad();
	await frames(page);
	await pad(0);
	await expect.poll(() => phase(page)).toBe('fire');
	await pad();
	// Skipped once the scene has begun.
	await skippable(page);
	await pad(2);
	await expect.poll(() => game(page, (g) => [g.home.phase, g.generation])).toEqual(['away', 2]);
	expect(await game(page, (g) => g.bus.log.filter((e) => e.type === 'run:ended').map((e) => e.payload.cause))).toEqual(['banked']);
});

test('Esc before the question will take an answer still only means one more room, however often', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'home-esc', 'renderer=none');
	// One Esc on a page no key or click has touched, as after opening it by pad: the browser closes the dialog itself.
	await atTheDoor(page, 200);
	// Held throughout: an Esc that came after the half second would be an answer, and the next one an Esc in play.
	const clock = await holdClock(page);
	await game(page, (g) => g.press('interact'));
	await expect(dialog(page)).toBeVisible();
	await game(page, (g) => g.press('interact', false));
	await page.keyboard.press('Escape');
	await clock.on(600);
	if (await dialog(page).isVisible()) await page.keyboard.press('Escape');
	await expect.poll(() => phase(page)).toBe('away');
	for (const times of [2, 3]) {
		await ask(page);
		for (let i = 0; i < times; i++) await page.keyboard.press('Escape');
		await clock.on(600);
		if (await dialog(page).isVisible()) await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		// Two close it, so a third is an Esc in play: the pause menu, which one more closes.
		await expect(page.locator('#settings-menu')).toBeVisible({ visible: times === 3 });
		if (times === 3) await page.keyboard.press('Escape');
		await expect.poll(() => phase(page)).toBe('away');
		expect(await game(page, (g) => [g.player.cinematic, g.paused])).toEqual([null, false]);
	}
	expect(await game(page, (g) => g.kingdom.history.length)).toBe(0);
	expect(errors).toEqual([]);
});

for (const [name, button] of [['A', 0], ['B', 1]] as const) {
	test(`closing the pause menu with pad ${name} leaves the question unanswered`, async ({ page }) => {
		await bootGame(page, `home-pause-${name}`, 'renderer=none');
		await atTheDoor(page, 200);
		await ask(page);
		const pad = async (...down: number[]) => {
			await page.evaluate((held) => {
				(navigator as unknown as { getGamepads: () => unknown[] }).getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), touched: false, value: held.includes(i) ? 1 : 0 })) }];
			}, down);
			await page.waitForTimeout(150);
			await frames(page);
		};
		await pad();
		await armed(page);
		await pad(15);
		await pad();
		await expect(page.locator('#home-stay')).toBeFocused();
		await pad(9);
		await pad();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(true);
		await pad(button);
		await expect(page.locator('dialog[open]:not(#home-ask)')).toHaveCount(0);
		await page.waitForTimeout(300);
		await expect(dialog(page)).toBeVisible();
		await pad();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
		expect(await phase(page)).toBe('asking');
		// Let go and pressed afresh, it answers.
		await pad(1);
		await expect.poll(() => phase(page)).toBe('away');
		expect(await game(page, (g) => g.kingdom.history.length)).toBe(0);
	});
}

test('after a stay nobody walks, collects or is hurt until Continue is pressed', async ({ page }) => {
	test.slow();
	await gotoGame(page, '/?seed=1&fresh=1&title=0&renderer=none&kingdom=home-prompt');
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook | undefined;
		return g?.currentRoom && g.player.controllable && !g.player.card;
	}, undefined, { timeout: 30_000 });
	await atTheDoor(page, 400);
	await ask(page);
	await armed(page);
	await page.locator('#home-stay').click();
	await skippable(page);
	await page.keyboard.press('KeyJ');
	await expect(page.locator('.hud-veil')).toHaveAttribute('data-mode', 'prompt', { timeout: 30_000 });
	const at = () => game(page, (g) => ({ x: g.playerPosition.x, z: g.playerPosition.z }));
	const before = await at();
	await page.keyboard.down('KeyS');
	await page.waitForTimeout(800);
	await page.keyboard.up('KeyS');
	expect(await at()).toEqual(before);
	await game(page, (g) => g.ctx.bus.emit('enemy:attack', { id: 'x', origin: { x: g.playerPosition.x, y: 1, z: g.playerPosition.z }, direction: { x: 0, y: 0, z: 1 }, radius: 2, damage: 1, knockback: 0 }));
	expect(await game(page, (g) => [g.kingdom.gift?.left, g.player.controllable])).toEqual([3, false]);
	await page.locator('.hud-continue').click();
	await expect.poll(() => game(page, (g) => g.player.controllable)).toBe(true);
	expect(await game(page, (g) => [g.generation, g.hearts.hearts, g.kingdom.gift?.left])).toEqual([2, 3, 3]);
});

test('the shield marks split only for a blow, and are read out', async ({ page }) => {
	await bootGame(page, 'home-marks', 'renderer=none');
	const gift = (left: number) => page.evaluate((n) => (window.__game as unknown as Hook).ctx.kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 3, left: n, from: 'Aldric' })), left);
	const split = page.locator('.hud-shield-split');
	const whole = page.locator('.hud-shield-pip[data-left="true"]');
	const spent = page.locator('.hud-shield-pip[data-left="false"]');
	await expect(page.locator('.hud-shield')).toBeHidden();
	await gift(3);
	await expect(whole).toHaveCount(3);
	await gift(2);
	await expect(whole).toHaveCount(2);
	await expect(spent).toHaveCount(1);
	expect(await split.count()).toBe(0);
	await game(page, (g) => g.do('damagePlayer', 1));
	await expect(split).toHaveCount(1);
	await expect(page.locator('.hud-live')).toHaveText('The shield turned a blow. One left.');
	await expect(split).toHaveCount(0);
	await expect(spent).toHaveCount(2);
	await game(page, (g) => g.do('damagePlayer', 1));
	await expect(page.locator('.hud-live')).toHaveText('The shield turned its last blow, and split.');
	await expect(page.locator('.hud-shield')).toHaveAttribute('aria-label', 'The shield has split');
	// What was lost stays in view for the rest of this life, and goes with it.
	await expect(split).toHaveCount(0);
	await expect(spent).toHaveCount(3);
	await page.evaluate(() => (window.__game as unknown as Hook).ctx.kingdom.update((k) => void delete k.gift));
	await expect(page.locator('.hud-shield')).toBeHidden();
});

test('paints the fireside, as one still under reduced motion, and leaves it for the card', async ({ page }) => {
	test.slow();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await noPixels(page);
	await bootGame(page, 'home-paint');
	await page.waitForFunction(() => (window.__game as unknown as Hook).setPiece?.loaded);
	await atTheDoor(page, 400);
	await ask(page);
	await armed(page);
	await page.locator('#home-stay').click();
	await expect.poll(() => game(page, (g) => g.setPiece)).toMatchObject({ mode: 'hearth', painted: true });
	expect(await game(page, (g) => g.bus.log.find((e) => e.type === 'home:fire')?.payload)).toMatchObject({ tier: 3, still: true });
	await expect(page.locator('.hud-tl')).toBeHidden();
	await expect.poll(() => game(page, (g) => g.generation), { timeout: 60_000 }).toBe(2);
	await expect.poll(() => page.evaluate(() => document.documentElement.dataset.setpiece ?? null)).not.toBe('hearth');
	await expect(page.locator('.hud-tl')).toBeVisible();
});

for (const file of ['m2-208570ee.json', 'm3a-16ec1806.json']) {
	test(`an heir from an older save can come home (${file})`, async ({ page }) => {
		const save = JSON.parse(readFileSync(new URL(`./saves/${file}`, import.meta.url), 'utf8')) as KingdomSave;
		await page.addInitScript(([key, value]) => void (localStorage.getItem(key!) ?? localStorage.setItem(key!, value!)), [`ana:kingdom:${save.kingdomId}`, JSON.stringify(save)]);
		await reload(page, save.kingdomId);
		expect(await game(page, (g) => g.kingdom.gift ?? null)).toBeNull();
		await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			g.ctx.run.pouch = 400;
		});
		await atTheDoor(page, 400);
		await ask(page);
		await armed(page);
		await page.locator('#home-stay').click();
		await expect.poll(() => phase(page)).toBe('fire');
		await reload(page, save.kingdomId);
		const now = await game(page, (g) => g.kingdom);
		expect(now.history).toHaveLength(save.history.length + 1);
		expect(now.history.slice(0, -1)).toEqual(save.history);
		expect(now).toMatchObject({ generation: save.generation + 1, gift: { tier: 3, left: 3, from: save.heir.name } });
	});
}

test.describe('on a phone', () => {
	test.use({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });

	test('a tap on the picture skips the evening by the fire (#803)', async ({ page }) => {
		await bootGame(page, 'home-tap', 'renderer=none');
		await atTheDoor(page, 400);
		await ask(page);
		await armed(page);
		await page.locator('#home-stay').tap();
		await expect.poll(() => phase(page)).toBe('fire');
		await skippable(page);
		await page.touchscreen.tap(460, 120);
		// Far sooner than the scene ends by itself.
		await expect.poll(() => phase(page), { timeout: 2000 }).not.toBe('fire');
		await expect.poll(() => game(page, (g) => g.generation)).toBe(2);
	});
});
