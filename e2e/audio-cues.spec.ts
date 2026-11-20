import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

interface AudioState {
	counts: Record<string, number>;
	unknown: string[];
}

const audio = (page: Page) => page.evaluate(() => (window.__game as unknown as { audio: AudioState }).audio);
const steps = async (page: Page) => (await audio(page)).counts['step-earth'] ?? 0;

test('the heir\'s footsteps sound on a run in the village and stop when the heir does (#258)', async ({ page }) => {
	await bootGame(page, 'audio-steps', 'renderer=none');
	expect(await steps(page)).toBe(0);

	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction(() => ((window.__game as unknown as { audio: AudioState }).audio.counts['step-earth'] ?? 0) >= 2);

	await page.evaluate(() => window.__game!.move(0, 0));
	// A few frames for the heir to come to rest, then nothing more.
	await page.waitForTimeout(400);
	const stopped = await steps(page);
	await page.waitForTimeout(800);
	expect(await steps(page)).toBe(stopped);
	expect((await audio(page)).unknown).toEqual([]);
});

test('Continue after a fall plays its cue, and the next heir\'s steps start again (#258)', async ({ page }) => {
	await bootGame(page, 'audio-continue', 'renderer=none');
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	// ?skipIntro=1 continues on the next frame, with no prompt to press.
	await page.waitForFunction(() => window.__game!.generation === 2 && ((window.__game as unknown as { audio: AudioState }).audio.counts.continue ?? 0) === 1);
	const before = await steps(page);
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction((n) => ((window.__game as unknown as { audio: AudioState }).audio.counts['step-earth'] ?? 0) > n, before);
	await page.evaluate(() => window.__game!.move(0, 0));
});
