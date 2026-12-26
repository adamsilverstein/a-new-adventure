import { bootGame, expect, test } from './game';

/** #474: the recorded sound effects load and play in the game, and the pause menu credits them. */
type Audio = { state: string; samples: number; counts: Record<string, number>; sounded: number };
const audio = () => (window.__game as unknown as { audio: Audio }).audio;

test('the recorded samples decode after the first gesture and the cues play them (#474)', async ({ page }) => {
	await bootGame(page, 'samples-load', 'renderer=none');
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => (window.__game as unknown as { audio: Audio }).audio.state === 'running');
	// Twenty-four files: three swings, three hits, the pot, the dash, the coin, the chest, the hurt, the door,
	// the impacts (the crate, the stone, the bramble, the log, three crunches, the wall and the thud) and three santoor strikes.
	await page.waitForFunction(() => (window.__game as unknown as { audio: Audio }).audio.samples === 24);
	const before = (await page.evaluate(audio)).sounded;
	await page.evaluate(() => (window.__game as unknown as { ctx: { bus: { emit(type: string, payload: unknown): void } } }).ctx.bus.emit('fx:sound', { cue: 'smash-pot' }));
	await expect.poll(async () => (await page.evaluate(audio)).sounded).toBe(before + 1);
});

test("the music's instruments download when the heir leaves the village, not before (#474)", async ({ page }) => {
	const fetched: string[] = [];
	page.on('request', (r) => {
		const file = /\/((?:gtr|clar|vln)-\d+)-[\w-]+\.mp3$/.exec(r.url())?.[1];
		if (file) fetched.push(file);
	});
	await bootGame(page, 'samples-music', 'renderer=none');
	await page.keyboard.press('KeyE');
	// The effects are in and the music is playing: whatever the village needs has been asked for.
	await page.waitForFunction(() => {
		const g = window.__game as unknown as { audio: Audio; music: { notes?: number } };
		return g.audio.samples === 24 && (g.music.notes ?? 0) > 0;
	});
	expect(fetched).toEqual([]);
	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge'));
	await page.waitForFunction(() => (window.__game as unknown as { music: { recorded: boolean } }).music.recorded);
	// 13 guitar, 8 clarinet and 7 violin notes, each asked for once.
	expect(fetched).toHaveLength(28);
	expect(new Set(fetched).size).toBe(28);
});

test('the pause menu credits every recording, with its author and licence (#474)', async ({ page }) => {
	await bootGame(page, 'samples-credits', 'renderer=none');
	await page.evaluate(() => window.__game!.do('openMenu'));
	const credits = page.locator('#settings-credits');
	await expect(credits).toBeVisible();
	await expect(credits).toContainText('The sound effects and some of the music are made from these recordings.');
	const group = (intro: string) => credits.locator('p', { hasText: intro }).locator('+ ul > li');
	await expect(group('made from these recordings')).toHaveCount(22);
	// The fonts have a group of their own (#580).
	await expect(group('set in these typefaces')).toHaveText([/^Grenze Gotisch by .*SIL OFL 1\.1/, /^Alegreya Sans by .*SIL OFL 1\.1/]);
	await expect(credits).toContainText('Wooden Stick Swing 1_4 by Joao_Janz (Freesound, CC0 1.0)');
	await expect(credits).toContainText('50 RPG sound effects by Kenney (OpenGameArt, CC0 1.0)');
	await expect(credits).toContainText('India Santoor by batchku (Freesound, CC0 1.0)');
	await expect(credits).toContainText('Guitar, Musical Instrument Samples by Lawrence Fritts (University of Iowa, Free for any use)');
	// The keys reach it: it is one stop at the end of the settings.
	await credits.focus();
	await expect(credits).toBeFocused();
	await credits.screenshot({ path: test.info().outputPath('credits.png') });
});
