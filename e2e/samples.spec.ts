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

test('the pause menu credits every recording, with its author and licence (#474)', async ({ page }) => {
	await bootGame(page, 'samples-credits', 'renderer=none');
	await page.evaluate(() => window.__game!.do('openMenu'));
	const credits = page.locator('#settings-credits');
	await expect(credits).toBeVisible();
	await expect(credits).toContainText('The sound effects and some of the music are made from these recordings.');
	await expect(credits.locator('li')).toHaveCount(22);
	await expect(credits).toContainText('Wooden Stick Swing 1_4 by Joao_Janz (Freesound, CC0 1.0)');
	await expect(credits).toContainText('50 RPG sound effects by Kenney (OpenGameArt, CC0 1.0)');
	await expect(credits).toContainText('India Santoor by batchku (Freesound, CC0 1.0)');
	await expect(credits).toContainText('Guitar, Musical Instrument Samples by Lawrence Fritts (University of Iowa, Free for any use)');
	// The keys reach it: it is one stop at the end of the settings.
	await credits.focus();
	await expect(credits).toBeFocused();
	await credits.screenshot({ path: test.info().outputPath('credits.png') });
});
