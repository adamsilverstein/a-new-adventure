import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { bootGame, gotoGame } from './game';

interface MusicState {
	beat: number;
	notes?: number;
}

const audioState = (page: Page) => page.evaluate(() => (window.__game as unknown as { audio: { state: string } }).audio.state);
const music = (page: Page) => page.evaluate(() => (window.__game as unknown as { music: MusicState }).music);

/**
 * Evaluate without a user activation. Playwright's own `evaluate` and
 * `waitForFunction` run as a user gesture, and Chromium starts any
 * AudioContext made after one, which would hide a broken unlock.
 */
async function quiet<T>(cdp: CDPSession, expression: string): Promise<T> {
	const { result } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false });
	return result.value as T;
}

/** Open the game as `bootGame` does, with no activation granted along the way. */
async function bootQuietly(page: Page, kingdom: string): Promise<CDPSession> {
	const cdp = await page.context().newCDPSession(page);
	await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=${kingdom}`);
	await expect.poll(() => quiet<boolean>(cdp, 'window.__game?.ready === true && window.__game.currentRoom !== null'), { timeout: 45_000 }).toBe(true);
	return cdp;
}

/** Hide or show the page as far as scripts can tell. Headless Chromium has no real way to background a tab. */
const SET_HIDDEN = (hidden: boolean) => `(() => {
	Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${hidden ? 'hidden' : 'visible'}' });
	Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${hidden} });
	document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
})()`;

const STATE = 'window.__game.audio.state';

// Playwright's own page.evaluate and waitForFunction run as user gestures, so after either one the next event
// of any kind starts the sound. These tests read the page with quiet() (no gesture) and check hasBeenActive to
// stay honest. Tracing is off because its snapshots run as gestures too. The autoplay flag only spells out the
// policy Chromium already applies; it is not what keeps the sound locked. Still muted, and still on the fake
// output that keeps the audio clock running (#187).
test.use({
	trace: 'off',
	launchOptions: { args: ['--mute-audio', '--disable-audio-output', '--autoplay-policy=document-user-activation-required'] },
});

/** True once anything has counted as a gesture. A test of the unlock is only honest while this is false. */
const ACTIVATED = 'navigator.userActivation.hasBeenActive';

test.describe('touch', () => {
	test.use({ hasTouch: true });

	test('the first tap starts the sound (#413)', async ({ page }) => {
		const cdp = await bootQuietly(page, 'audio-first-tap');
		expect(await quiet(cdp, ACTIVATED)).toBe(false);
		expect(await quiet(cdp, STATE)).toBe('suspended');

		// One tap as raw touch input: the events and the activation a finger gives, and no more.
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 640, y: 300 }] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

		await expect.poll(() => quiet(cdp, STATE), { timeout: 10_000 }).toBe('running');
	});
});

test('hiding the page suspends the sound, and showing it picks the music up where it was (#413), behind the pause menu and after Resume (#422)', async ({ page }) => {
	await bootGame(page, 'audio-hide');
	await page.keyboard.press('KeyE');
	await expect.poll(() => audioState(page)).toBe('running');
	// The music loads after the unlock; wait until it has played a few notes.
	await expect.poll(async () => (await music(page)).notes ?? 0, { timeout: 30_000 }).toBeGreaterThan(3);

	await page.evaluate(SET_HIDDEN(true));
	await expect.poll(() => audioState(page)).toBe('suspended');
	// settings/ paused the game first (#422), so the menu's opening cue was asked for once before the fade.
	expect(await page.evaluate(() => (window.__game as unknown as { audio: { counts: Record<string, number> } }).audio.counts['ui-open'])).toBe(1);
	const asleep = await music(page);
	await page.waitForTimeout(1000);
	// The context clock stopped, so the music's did too: nothing scheduled, and nothing to catch up on later.
	// (Frames keep coming here, as the page is only hidden as far as scripts can tell.)
	const later = await music(page);
	expect(later.beat).toBe(asleep.beat);
	expect(later.notes).toBe(asleep.notes);

	await page.evaluate(SET_HIDDEN(false));
	await expect.poll(() => audioState(page)).toBe('running');
	// The game paused as the page hid (#422), and the music plays on behind the pause menu as it does for any pause.
	expect(await page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(true);
	await expect.poll(async () => (await music(page)).notes!, { timeout: 15_000 }).toBeGreaterThan(asleep.notes!);

	await page.locator('#menu-resume').click();
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(false);
	expect(await audioState(page)).toBe('running');
	const resumed = (await music(page)).notes!;
	await expect.poll(async () => (await music(page)).notes!, { timeout: 15_000 }).toBeGreaterThan(resumed);
});

test('a page hidden before any gesture stays locked when it shows again (#413)', async ({ page }) => {
	const cdp = await bootQuietly(page, 'audio-hide-locked');
	await quiet(cdp, SET_HIDDEN(true));
	await quiet(cdp, SET_HIDDEN(false));
	await page.waitForTimeout(300);
	expect(await quiet(cdp, ACTIVATED)).toBe(false);
	expect(await quiet(cdp, STATE)).toBe('suspended');
});
