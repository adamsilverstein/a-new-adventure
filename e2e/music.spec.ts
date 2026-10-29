import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

interface MusicHook {
	playing: boolean;
	targets: Record<string, number>;
	gains: Record<string, number>;
	scheduled: number;
}

const music = (page: Page) => page.evaluate(() => (window.__game as unknown as { music: MusicHook }).music);

/** Boot and unlock audio with a key press, as a player's first input does. */
async function bootWithSound(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom);
	await page.keyboard.press('Shift');
	await page.waitForFunction(() => {
		const g = window.__game as unknown as { music: MusicHook; audio: { state: string } };
		return g.music.playing && g.audio.state === 'running' && g.music.scheduled > 0;
	});
}

test('entering the forest brings up the exploration layer', async ({ page }) => {
	await bootWithSound(page, 'music-forest');
	expect((await music(page)).targets).toMatchObject({ village: 1, forest: 0 });
	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge'));
	await page.waitForFunction(() => {
		const m = (window.__game as unknown as { music: MusicHook }).music;
		return m.gains.forest > 0.5 && m.gains.village < 0.5;
	});
});

test('enemies bring in the combat layer within a second', async ({ page }) => {
	await bootWithSound(page, 'music-combat');
	// Timed in the page, so Playwright round-trips under load don't count.
	const ms = await page.evaluate(
		() =>
			new Promise<number>((done) => {
				const g = window.__game as unknown as { music: MusicHook; do(a: string, ...args: unknown[]): unknown };
				const start = performance.now();
				g.do('spawnEnemy', 'rusher', 10, 6);
				const poll = () => (g.music.gains.combat > 0.5 || performance.now() - start > 5_000 ? done(performance.now() - start) : requestAnimationFrame(poll));
				poll();
			}),
	);
	expect(ms).toBeLessThan(1_000);
	await page.evaluate(() => window.__game!.do('clearEnemies'));
	await page.waitForFunction(() => (window.__game as unknown as { music: MusicHook }).music.targets.combat === 0);
});

test('music follows the music volume setting', async ({ page }) => {
	await bootWithSound(page, 'music-volume');
	await page.evaluate(() => window.__game!.do('setSettings', { musicVolume: 0 }));
	expect(await page.evaluate(() => (window.__game as unknown as { audio: { buses: { music: number } } }).audio.buses.music)).toBe(0);
	const before = (await music(page)).scheduled;
	await page.waitForTimeout(1_000);
	expect((await music(page)).scheduled).toBe(before);
	await page.evaluate(() => window.__game!.do('setSettings', { musicVolume: 0.7 }));
	await page.waitForFunction((n) => (window.__game as unknown as { music: MusicHook }).music.scheduled > n, before);
});
