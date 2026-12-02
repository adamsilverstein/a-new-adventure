import { expect, test, type CDPSession, type Page } from '@playwright/test';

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
	});
}

/** Open the game with its first card and no activation granted along the way; wait for that card to pass. */
async function bootQuietly(page: Page, kingdom: string): Promise<CDPSession> {
	await addPad(page);
	const cdp = await page.context().newCDPSession(page);
	await page.goto(`/?seed=1&fresh=1&kingdom=${kingdom}&renderer=none`);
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
