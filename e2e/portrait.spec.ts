import { expect, test, type Page } from '@playwright/test';
import { addFinePointer, bootGame } from './game';

/**
 * #428: a phone or tablet held upright gets a card that asks for landscape, over a paused game. A turn is a
 * viewport resize (the card reads the viewport's orientation), and fingers are raw touch events, so the holds
 * the card must let go are held the way a thumb holds them.
 *
 * Everything here reads state, events and DOM boxes, so the game boots with `renderer=none`; only the PR
 * screenshots keep the canvas.
 */

/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test e2e/portrait.spec.ts`. */
const MEDIA = 'docs/pr-media/428';
const CAPTURE = !!process.env.CAPTURE;

type Point = { x: number; y: number };
type Hook = {
	tick: number;
	paused: boolean;
	menuTab: string | null;
	events: string[];
	hearts: { hearts: number; max: number };
	enemies: { id: string; hp: number }[];
	cinematic: string | null;
	step(n: number): void;
	emit(type: string, payload: unknown): void;
	do(action: string, ...args: unknown[]): unknown;
	turnCard: { shown: boolean; holds: boolean };
	touch: { shown: boolean; stick: { down: boolean }; held: string[] };
	hud: { card: boolean; cardsShown: number; prompt: string };
	ctx: {
		time: { speed: number };
		input: { device: string; held(action: string): boolean; move(): Point };
		entities: { player: { controllable: boolean } | null };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const PHONE = { width: 844, height: 390 };
const PHONE_UPRIGHT = { width: 390, height: 844 };
const TABLET = { width: 1180, height: 820 };
const TABLET_UPRIGHT = { width: 820, height: 1180 };
const LINE = 'Turn your device sideways to play.';

const card = (page: Page) => page.locator('#turn-card');
const menu = (page: Page) => page.locator('#settings-menu');
const notice = (page: Page) => page.locator('#stale-notice');
const count = (page: Page, type: string) => page.evaluate((t) => window.__game!.events.filter((e) => e === t).length, type);
/** What is drawn on top in the middle of the page: the id of the dialog that owns that point. */
const onTop = (page: Page) => page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('dialog')?.id ?? null);

/** Lets `n` frames go by and says how many fixed steps ran in them. A paused game runs none, however long the frames took. */
const stepsOver = (page: Page, n: number) =>
	page.evaluate(
		(n) =>
			new Promise<number>((done) => {
				const g = window.__game as unknown as { tick: number };
				const before = g.tick;
				let left = n;
				const frame = () => (--left > 0 ? requestAnimationFrame(frame) : done(g.tick - before));
				requestAnimationFrame(frame);
			}),
		n,
	);

/** Turning the device is a resize: the frame after it, the card has heard. */
async function turn(page: Page, view: { width: number; height: number }): Promise<void> {
	await page.setViewportSize(view);
	await stepsOver(page, 2);
}

async function setHidden(page: Page, hidden: boolean): Promise<void> {
	await page.evaluate((h) => {
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
		Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
	}, hidden);
}

async function boot(page: Page, kingdom: string, canvas = false): Promise<void> {
	await bootGame(page, kingdom, canvas ? '' : 'renderer=none');
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}

test.use({ hasTouch: true, viewport: PHONE });
test.beforeEach(async ({ page }) => {
	// Boots the game; slow on a busy machine.
	test.slow();
	// A gamepad on the desk of whoever runs this is read by headless Chromium, and would take the device from touch.
	await page.addInitScript(() => {
		const pads: unknown[] = [];
		Object.defineProperty(navigator, 'getGamepads', { value: () => pads });
		(window as unknown as { __pads: unknown[] }).__pads = pads;
	});
});

/** A pad with one button down (1 is B, which backs out of the menu) for a few frames, then gone. */
async function padPress(page: Page, button: number): Promise<void> {
	await page.evaluate((button) => {
		const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === button, touched: i === button, value: i === button ? 1 : 0 }));
		(window as unknown as { __pads: unknown[] }).__pads.push({ connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 });
	}, button);
	await stepsOver(page, 3);
	await page.evaluate(() => void ((window as unknown as { __pads: unknown[] }).__pads.length = 0));
	await stepsOver(page, 2);
}

test.describe('a phone turned upright in play', () => {
	test('the card covers a paused game, lets go of every finger, and turning back plays on with no menu', async ({ page }) => {
		await boot(page, 'portrait-play');
		await game(page, (g) => g.do('enterRoom', 'pot-corridor'));
		await expect.poll(() => game(page, (g) => g.enemies.length)).toBe(1);
		await expect(card(page)).toBeHidden();

		// A thumb on the stick and another on Attack, held as the phone turns.
		const cdp = await page.context().newCDPSession(page);
		const stick = { id: 1, x: 140, y: 270 };
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...stick, x: 190 }] });
		const attack = (await page.locator('#touch-controls .touch-button[data-action="attack"]').boundingBox())!;
		const thumb = { id: 2, x: attack.x + attack.width / 2, y: attack.y + attack.height / 2 };
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...stick, x: 190 }, thumb] });
		await stepsOver(page, 2);
		const held = await game(page, (g) => ({ stick: g.touch.stick.down, buttons: g.touch.held, attack: g.ctx.input.held('attack'), right: g.ctx.input.move().x > 0.5 }));
		expect(held).toEqual({ stick: true, buttons: ['attack'], attack: true, right: true });
		const hearts = await game(page, (g) => g.hearts.hearts);

		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeVisible();
		expect(await onTop(page)).toBe('turn-card');
		// The whole page, edge to edge.
		expect(await card(page).boundingBox()).toEqual({ x: 0, y: 0, ...PHONE_UPRIGHT });
		// Both fingers are still on the glass, and nothing is held.
		const after = await game(page, (g) => ({
			paused: g.paused,
			card: g.turnCard,
			speed: g.ctx.time.speed,
			stick: g.touch.stick.down,
			buttons: g.touch.held,
			attack: g.ctx.input.held('attack'),
			move: g.ctx.input.move(),
			controls: g.touch.shown,
		}));
		expect(after).toEqual({ paused: true, card: { shown: true, holds: true }, speed: 0, stick: false, buttons: [], attack: false, move: { x: 0, y: 0 }, controls: false });
		// No step runs, so the rusher never reaches the heir.
		expect(await stepsOver(page, 40)).toBe(0);
		expect(await game(page, (g) => g.hearts.hearts)).toBe(hearts);
		expect(await count(page, 'game:paused')).toBe(1);

		// Keys reach neither the menu nor the heir, and Esc does not close the card.
		await page.keyboard.press('Escape');
		await page.keyboard.press('KeyP');
		await page.keyboard.press('KeyM');
		await stepsOver(page, 2);
		await expect(card(page)).toBeVisible();
		await expect(menu(page)).toBeHidden();
		expect(await game(page, (g) => g.menuTab)).toBe('settings');
		expect(await count(page, 'screen:opened')).toBe(0);

		await turn(page, PHONE);
		await expect(card(page)).toBeHidden();
		await expect(menu(page)).toBeHidden();
		expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard, speed: g.ctx.time.speed }))).toEqual({ paused: false, card: { shown: false, holds: false }, speed: 1 });
		await expect.poll(() => stepsOver(page, 5)).toBeGreaterThan(0);
		expect(await count(page, 'game:paused')).toBe(1);
		expect(await count(page, 'game:resumed')).toBe(1);
		// The fingers that never lifted hold nothing in the resumed game.
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, buttons: g.touch.held, attack: g.ctx.input.held('attack'), move: g.ctx.input.move() }))).toEqual({
			stick: false,
			buttons: [],
			attack: false,
			move: { x: 0, y: 0 },
		});

		// Lifted and put down again, Attack holds as before: nothing stuck.
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await stepsOver(page, 2);
		// The keys above made the keyboard the device as they came up; a touch on the field brings the buttons back.
		await page.touchscreen.tap(PHONE.width * 0.6, PHONE.height * 0.3);
		await expect(page.locator('#touch-controls')).toBeVisible();
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
		await stepsOver(page, 2);
		expect(await game(page, (g) => ({ buttons: g.touch.held, attack: g.ctx.input.held('attack') }))).toEqual({ buttons: ['attack'], attack: true });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	});

	test('the card is announced by its line, and holds at 200% text on a small phone', async ({ page }) => {
		await boot(page, 'portrait-a11y');
		await game(page, (g) => g.do('setSettings', { textScale: 2 }));
		for (const view of [PHONE_UPRIGHT, { width: 320, height: 568 }]) {
			await turn(page, view);
			// An alert dialog named by the line under the picture, with focus on it, and the page behind it inert.
			const dialog = page.getByRole('alertdialog', { name: LINE });
			await expect(dialog).toBeVisible();
			await expect(dialog).toBeFocused();
			expect(await card(page).evaluate((e) => e.matches(':modal'))).toBe(true);
			const fit = await card(page).evaluate((e) => {
				const inside = (el: Element) => {
					const r = el.getBoundingClientRect();
					return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0 && r.height > 0;
				};
				const picture = e.querySelector('svg')!;
				const line = e.querySelector('p')!;
				return {
					px: parseFloat(getComputedStyle(line).fontSize),
					wide: e.scrollWidth <= e.clientWidth,
					tall: e.scrollHeight <= e.clientHeight,
					picture: inside(picture),
					line: inside(line),
					// A picture first, and the line under it.
					under: line.getBoundingClientRect().top >= picture.getBoundingClientRect().bottom,
				};
			});
			expect(fit, `${view.width}x${view.height}`).toEqual({ px: 40, wide: true, tall: true, picture: true, line: true, under: true });
			await turn(page, PHONE);
			await expect(card(page)).toBeHidden();
		}
	});
});

test.describe('loading the page upright', () => {
	test.use({ viewport: PHONE_UPRIGHT });

	test('the card comes first, and the first heir card plays after the turn', async ({ page }) => {
		// With the generation card, which `skipIntro` leaves out.
		await page.goto('/?seed=1&fresh=1&kingdom=portrait-load&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('run:started'));
		await expect(card(page)).toBeVisible();
		expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard, heir: g.hud.card }))).toEqual({ paused: true, card: { shown: true, holds: true }, heir: true });

		// Longer than the heir card's 2 s: three seconds of frames at 60 a second, more on a slow machine.
		expect(await stepsOver(page, 180)).toBe(0);
		expect(await game(page, (g) => ({ heir: g.hud.card, shown: g.hud.cardsShown, tick: g.tick }))).toEqual({ heir: true, shown: 1, tick: 0 });
		expect(await count(page, 'intro:finished')).toBe(0);

		await turn(page, PHONE);
		await expect(card(page)).toBeHidden();
		// Still up just after the turn: it has its whole time to run.
		expect(await game(page, (g) => g.hud.card)).toBe(true);
		await expect.poll(() => game(page, (g) => g.hud.card), { timeout: 15_000 }).toBe(false);
		expect(await count(page, 'intro:finished')).toBe(1);
		expect(await game(page, (g) => ({ shown: g.hud.cardsShown, paused: g.paused }))).toEqual({ shown: 1, paused: false });
		await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
	});
});

test.describe('a desktop', () => {
	// No touch screen at all: a mouse and a keyboard.
	test.use({ hasTouch: false, viewport: PHONE_UPRIGHT });

	test('a window taller than wide never gets the card', async ({ page }) => {
		await boot(page, 'portrait-desktop');
		await expect(card(page)).toBeHidden();
		expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard.shown, device: g.ctx.input.device }))).toEqual({ paused: false, card: false, device: 'keyboard' });
		// Dragged wide and tall again, with a key and a click on the way.
		await turn(page, PHONE);
		await page.keyboard.press('KeyD');
		await page.mouse.click(300, 200);
		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeHidden();
		expect(await count(page, 'game:paused')).toBe(0);
		await expect.poll(() => stepsOver(page, 5)).toBeGreaterThan(0);
	});
});

test.describe('a laptop with a touch screen', () => {
	test('never gets the card, even after a touch makes touch the device', async ({ page }) => {
		await addFinePointer(page);
		await page.setViewportSize(PHONE_UPRIGHT);
		await boot(page, 'portrait-laptop');
		await expect(card(page)).toBeHidden();
		await page.touchscreen.tap(250, 300);
		await stepsOver(page, 2);
		expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
		await turn(page, PHONE);
		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeHidden();
		expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard.shown }))).toEqual({ paused: false, card: false });
		expect(await count(page, 'game:paused')).toBe(0);
	});
});

test.describe('with something else holding the game', () => {
	test('turned with the pause menu open: the card covers it, and turning back leaves the menu and the pause', async ({ page }) => {
		await boot(page, 'portrait-menu');
		await game(page, (g) => g.do('openMenu', 'map'));
		await expect(menu(page)).toBeVisible();

		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeVisible();
		expect(await onTop(page)).toBe('turn-card');
		expect(await game(page, (g) => g.turnCard)).toEqual({ shown: true, holds: false });
		// A pause key, or B on a pad, would close the menu under the card and start a resume there.
		await page.keyboard.press('KeyP');
		await page.keyboard.press('Escape');
		await padPress(page, 1);

		await turn(page, PHONE);
		await expect(card(page)).toBeHidden();
		await expect(menu(page)).toBeVisible();
		expect(await game(page, (g) => ({ paused: g.paused, tab: g.menuTab }))).toEqual({ paused: true, tab: 'map' });
		expect(await stepsOver(page, 20)).toBe(0);
		expect(await count(page, 'game:paused')).toBe(1);
		expect(await count(page, 'game:resumed')).toBe(0);

		// The menu still works: Resume is one tap away.
		await page.locator('#menu-resume').tap();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
		expect(await count(page, 'game:resumed')).toBe(1);
	});

	test('the page hides behind the card: turning back lands on the pause menu, not a live fight', async ({ page }) => {
		await boot(page, 'portrait-hide');
		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeVisible();

		await setHidden(page, true);
		await stepsOver(page, 2);
		await setHidden(page, false);
		// Back on the page, still upright: the card alone, with no menu drawn over it.
		expect(await onTop(page)).toBe('turn-card');
		await expect(menu(page)).toBeHidden();
		expect(await count(page, 'game:paused')).toBe(1);

		await turn(page, PHONE);
		await expect(card(page)).toBeHidden();
		await expect(menu(page)).toBeVisible();
		await expect(page.locator('#menu-resume')).toBeFocused();
		expect(await game(page, (g) => g.paused)).toBe(true);
		expect(await stepsOver(page, 20)).toBe(0);
		// One pause all the way through: the card's became the menu's, with no resume between them.
		expect(await count(page, 'game:paused')).toBe(1);
		expect(await count(page, 'game:resumed')).toBe(0);
		await page.locator('#menu-resume').tap();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
		expect(await count(page, 'game:resumed')).toBe(1);
	});

	test('turned in the same task as the menu closing: the late close event starts no resume for the next menu', async ({ page }) => {
		await boot(page, 'portrait-closing');
		await game(page, (g) => g.do('openMenu'));
		await expect(menu(page)).toBeVisible();
		// The dialog's close event comes a task after close(): the turn lands in between. The query is forced, since a real resize is a task of its own.
		await page.evaluate(() => {
			const real = window.matchMedia.bind(window);
			const w = window as unknown as { __upright: boolean };
			w.__upright = true;
			window.matchMedia = (query: string) => (query === '(orientation: portrait)' ? ({ matches: w.__upright, media: query } as MediaQueryList) : real(query));
			window.__game!.do('closeMenu');
			window.dispatchEvent(new Event('resize'));
		});
		await stepsOver(page, 3);
		await expect(card(page)).toBeVisible();
		expect(await game(page, (g) => ({ paused: g.paused, card: g.turnCard }))).toEqual({ paused: true, card: { shown: true, holds: true } });

		await page.evaluate(() => {
			(window as unknown as { __upright: boolean }).__upright = false;
			window.dispatchEvent(new Event('resize'));
		});
		await expect(card(page)).toBeHidden();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);

		// The next menu holds the game for as long as it is open.
		await game(page, (g) => g.do('openMenu'));
		await expect(menu(page)).toBeVisible();
		expect(await stepsOver(page, 20)).toBe(0);
		expect(await game(page, (g) => ({ paused: g.paused, speed: g.ctx.time.speed }))).toEqual({ paused: true, speed: 0 });
	});

	test('turned while the menu waits for a key to bind: the wait ends, and a key under the card binds nothing', async ({ page }) => {
		await boot(page, 'portrait-capture');
		await game(page, (g) => g.do('openMenu'));
		// A key first: on touch the binding rows are hidden until one is pressed (#427).
		await page.keyboard.press('Shift');
		await page.locator('#bind-keyboard-attack-add').click();
		const bound = () => page.evaluate(() => (window.__game!.settings as { bindings: { keyboard: { attack: string[] } } }).bindings.keyboard.attack);
		const before = await bound();

		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeVisible();
		await page.keyboard.press('KeyK');
		await page.mouse.click(100, 100, { button: 'middle' });
		await stepsOver(page, 2);
		await turn(page, PHONE);
		await expect(menu(page)).toBeVisible();
		expect(await bound()).toEqual(before);
		// Nothing is still waiting: the next key binds nothing either.
		await page.keyboard.press('KeyK');
		expect(await bound()).toEqual(before);
	});

	test('the newer-save notice comes up behind the card, and is what turning back shows', async ({ page }) => {
		await boot(page, 'portrait-stale');
		await turn(page, PHONE_UPRIGHT);
		await game(page, (g) => g.emit('kingdom:stale', { kingdomId: 'portrait-stale' }));
		await expect(notice(page)).toBeVisible();
		expect(await onTop(page)).toBe('turn-card');
		// A on a pad is the notice's button, and it loads the newer save: not from under the card, however long after.
		await page.evaluate(() => void ((window as unknown as { __kept: boolean }).__kept = true));
		await page.waitForTimeout(600);
		await padPress(page, 0);
		expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);

		await turn(page, PHONE);
		await expect(card(page)).toBeHidden();
		expect(await onTop(page)).toBe('stale-notice');
		// Nothing resumes after the notice.
		expect(await game(page, (g) => g.paused)).toBe(true);
		expect(await stepsOver(page, 20)).toBe(0);
		expect(await count(page, 'game:resumed')).toBe(0);

		// Turned again under the notice: the card covers it, and takes nothing from it.
		await turn(page, PHONE_UPRIGHT);
		expect(await onTop(page)).toBe('turn-card');
		await turn(page, PHONE);
		expect(await onTop(page)).toBe('stale-notice');
		expect(await game(page, (g) => g.paused)).toBe(true);
	});

	test('turned during a cinematic: the shot holds behind the card and ends after the turn', async ({ page }) => {
		await boot(page, 'portrait-cinematic');
		// The request and the turn's pause before any step, so a starved runner cannot let the shot end first.
		await game(page, (g) => {
			g.ctx.time.speed = 0;
			g.emit('cinematic:request', { id: 'portrait', focus: { x: 0, y: 0, z: 0 }, distance: 6, pushMs: 200, holdMs: 400, skipAfterMs: 0 });
		});
		expect(await game(page, (g) => g.cinematic)).toBe('portrait');
		await turn(page, PHONE_UPRIGHT);
		await expect(card(page)).toBeVisible();
		// Longer than the whole 600 ms shot.
		expect(await stepsOver(page, 90)).toBe(0);
		expect(await game(page, (g) => g.cinematic)).toBe('portrait');

		await turn(page, PHONE);
		await expect.poll(() => game(page, (g) => g.cinematic), { timeout: 15_000 }).toBeNull();
		expect(await count(page, 'cinematic:ended')).toBe(1);
		expect(await game(page, (g) => ({ paused: g.paused, controllable: g.ctx.entities.player?.controllable }))).toEqual({ paused: false, controllable: true });
	});
});

test.describe('PR media', () => {
	test.skip(!CAPTURE, 'screenshots are taken with CAPTURE=1');

	for (const [name, upright, level] of [
		['phone', PHONE_UPRIGHT, PHONE],
		['tablet', TABLET_UPRIGHT, TABLET],
	] as const) {
		test(`screenshots on a ${name}`, async ({ page }) => {
			await page.setViewportSize(level);
			await boot(page, `portrait-media-${name}`, true);
			await page.waitForTimeout(600);
			await turn(page, upright);
			await expect(card(page)).toBeVisible();
			await page.waitForTimeout(300);
			await page.screenshot({ path: `${MEDIA}/${name}-${upright.width}x${upright.height}-card.png` });
			await turn(page, level);
			await expect(card(page)).toBeHidden();
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/${name}-${level.width}x${level.height}-turned-back.png` });
		});
	}
});
