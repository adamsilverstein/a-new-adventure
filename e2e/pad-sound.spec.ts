import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from './game';

// Playwright's Chromium lets sound start with no gesture; ask for the shipping policy, as audio-lifecycle.spec.ts does.
// Tracing is off because its snapshots run in the page as user gestures, which would start the sound.
test.use({
	trace: 'off',
	launchOptions: { args: ['--mute-audio', '--disable-audio-output', '--autoplay-policy=document-user-activation-required'] },
});

/**
 * Evaluate without a user activation. Playwright's own `evaluate`, `waitForFunction` and locator checks run as a
 * user gesture, which would start the sound and hide what a pad player gets.
 */
async function quiet<T>(cdp: CDPSession, expression: string): Promise<T> {
	const { result } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: false });
	return result.value as T;
}

const STATE = 'window.__game.audio.state';
const HINT = 'window.__game.hud.soundHint';
const CARD = 'window.__game.hud.card';
const DEVICE = 'window.__game.ctx.input.device';
/** True once anything has counted as a gesture. The test is only honest while this is false. */
const ACTIVATED = 'navigator.userActivation.hasBeenActive';

/** A stand-in pad, read through `getGamepads` as the game polls it. The browser can't be given a real one headless. */
async function addPad(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
		// Count every try at starting the sound, whether the browser lets it or not.
		const w = window as unknown as { __resumes: number };
		w.__resumes = 0;
		const resume = AudioContext.prototype.resume;
		AudioContext.prototype.resume = function (this: AudioContext) {
			w.__resumes++;
			return resume.call(this);
		};
	});
}

/** Open the game with its first card and no activation granted along the way; wait for that card to pass. */
async function bootQuietly(page: Page, kingdom: string): Promise<CDPSession> {
	await addPad(page);
	const cdp = await page.context().newCDPSession(page);
	await page.goto(`/?seed=1&fresh=1&title=0&kingdom=${kingdom}&renderer=none`);
	await expect.poll(() => quiet<boolean>(cdp, `window.__game?.ready === true && window.__game.events.includes('intro:finished')`), { timeout: 45_000 }).toBe(true);
	return cdp;
}

/** X, which is Attack and never skips a card: two frames down and two up, so every poll sees each edge. */
const TAP_X = `(async () => {
	const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	window.__pad.buttons[2].pressed = true;
	await frames();
	window.__pad.buttons[2].pressed = false;
	await frames();
})()`;

/** Y, which is Interact and skips a card half a second in. */
const TAP_Y = TAP_X.replaceAll('buttons[2]', 'buttons[3]');

/** The left stick pushed right and let go, two frames each way. */
const TILT = `(async () => {
	const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	window.__pad.axes[0] = 1;
	await frames();
	window.__pad.axes[0] = 0;
	await frames();
})()`;

const RESUMES = 'window.__resumes';

/** A fresh generation card, as generation/ starts one. */
const CARD_NOW = `(() => { const g = window.__game; g.emit('generation:started', { generation: g.generation, heirName: g.heir, changedRooms: [] }); })()`;

test('a pad player with no sound is told how to get it on the card, and a key starts it (#418)', async ({ page }) => {
	const cdp = await bootQuietly(page, 'pad-sound');
	expect(await quiet(cdp, STATE)).toBe('suspended');

	// The first pad press tries to start the sound. Chromium doesn't count it as a user activation, so the
	// sound still waits: the case the hint is for. (Whether a real pad counts is for a real controller.)
	await quiet(cdp, TAP_X);
	expect(await quiet(cdp, DEVICE)).toBe('gamepad');
	expect(await quiet(cdp, ACTIVATED)).toBe(false);
	expect(await quiet(cdp, STATE)).toBe('suspended');

	await quiet(cdp, CARD_NOW);
	await expect.poll(() => quiet(cdp, HINT)).toBe('Press any key, click or tap for sound');
	expect(await quiet(cdp, CARD)).toBe(true);

	// A key starts the sound and the hint goes, with the card still up.
	await page.keyboard.press('KeyJ');
	await expect.poll(() => quiet(cdp, STATE)).toBe('running');
	await expect.poll(() => quiet(cdp, HINT)).toBeNull();
});

test('the hint shows on one card only, and never on the keyboard (#418)', async ({ page }) => {
	const cdp = await bootQuietly(page, 'pad-sound-once');

	// The keyboard is the device and the sound waits: a plain card.
	await quiet(cdp, CARD_NOW);
	await expect.poll(() => quiet(cdp, CARD)).toBe(true);
	expect(await quiet(cdp, HINT)).toBeNull();
	await expect.poll(() => quiet(cdp, CARD), { timeout: 10_000 }).toBe(false);

	await quiet(cdp, TAP_X);
	await quiet(cdp, CARD_NOW);
	await expect.poll(() => quiet(cdp, HINT)).not.toBeNull();
	await expect.poll(() => quiet(cdp, CARD), { timeout: 10_000 }).toBe(false);

	// The next card, still on the pad and still silent, says nothing more.
	await quiet(cdp, CARD_NOW);
	await expect.poll(() => quiet(cdp, CARD)).toBe(true);
	expect(await quiet(cdp, HINT)).toBeNull();
	expect(await quiet(cdp, STATE)).toBe('suspended');
	expect(await quiet(cdp, ACTIVATED)).toBe(false);
});

test('a stick tilt first spends nothing: the first button after it still tries to start the sound (#418)', async ({ page }) => {
	const cdp = await bootQuietly(page, 'pad-sound-stick');
	await quiet(cdp, TILT);
	expect(await quiet(cdp, DEVICE)).toBe('gamepad');
	const afterTilt = await quiet<number>(cdp, RESUMES);
	await quiet(cdp, TAP_X);
	expect(await quiet<number>(cdp, RESUMES)).toBeGreaterThan(afterTilt);
	// And the one after that tries again, since this browser didn't count the first.
	const afterX = await quiet<number>(cdp, RESUMES);
	await quiet(cdp, TAP_X);
	expect(await quiet<number>(cdp, RESUMES)).toBeGreaterThan(afterX);
	expect(await quiet(cdp, ACTIVATED)).toBe(false);
	expect(await quiet(cdp, STATE)).toBe('suspended');
});

test('Y skipping the first card shows the hint instead of closing the card under it (#418)', async ({ page }) => {
	await addPad(page);
	const cdp = await page.context().newCDPSession(page);
	await page.goto('/?seed=1&fresh=1&title=0&kingdom=pad-sound-y&renderer=none');
	await expect.poll(() => quiet<boolean>(cdp, 'window.__game?.ready === true && window.__game.hud.card === true'), { timeout: 45_000 }).toBe(true);
	// Past the half second after which Interact skips the card.
	await quiet(cdp, 'new Promise((r) => setTimeout(r, 700))');
	expect(await quiet(cdp, CARD)).toBe(true);
	await quiet(cdp, TAP_Y);
	// The press brought the pad in and the hint came up: the card stayed for it.
	expect(await quiet(cdp, CARD)).toBe(true);
	expect(await quiet(cdp, HINT)).toBe('Press any key, click or tap for sound');
	// A second Y does skip it, now that the hint has been seen.
	await quiet(cdp, TAP_Y);
	await expect.poll(() => quiet(cdp, CARD)).toBe(false);
	expect(await quiet(cdp, STATE)).toBe('suspended');
	expect(await quiet(cdp, ACTIVATED)).toBe(false);
});
