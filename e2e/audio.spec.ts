import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

interface AudioState {
	state: string;
	counts: Record<string, number>;
	sounded: number;
	voices: number;
	unknown: string[];
	buses: { master: number; music: number; sfx: number; ui: number; ducked: boolean };
}

const audio = (page: Page) => page.evaluate(() => (window.__game as unknown as { audio: AudioState }).audio);

/** Count every AudioContext the page makes, so we can prove only audio/ makes one. */
async function countContexts(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const w = window as unknown as { AudioContext: typeof AudioContext; __contexts: number };
		w.__contexts = 0;
		const Real = w.AudioContext;
		w.AudioContext = class extends Real {
			constructor(options?: AudioContextOptions) {
				super(options);
				w.__contexts++;
			}
		};
	});
}

test('smashing a pot asks audio/ for a crunch, and only audio/ makes a context', async ({ page }) => {
	await countContexts(page);
	await bootGame(page, 'audio-smash');
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => ((window.__game as unknown as { audio: AudioState }).audio.counts.crunch ?? 0) >= 1);

	const events = await page.evaluate(() => window.__game!.events);
	expect(events).toContain('fx:sound');
	const a = await audio(page);
	expect(a.state).toBe('running');
	expect(a.sounded).toBeGreaterThanOrEqual(1);
	expect(a.unknown).toEqual([]);
	expect(await page.evaluate(() => (window as unknown as { __contexts: number }).__contexts)).toBe(1);
	const juice = await page.evaluate(() => (window.__game as unknown as { juice: Record<string, unknown> }).juice);
	expect(juice).not.toHaveProperty('audio');
});

test('music and effects sliders drive the buses and persist across a reload', async ({ page }) => {
	// Two boots of the game; give it the budget of two tests.
	test.setTimeout(60_000);
	await bootGame(page, 'audio-sliders');
	await page.evaluate(() => window.__game!.do('openMenu'));
	const music = page.getByLabel('Music', { exact: true });
	const effects = page.getByLabel('Effects', { exact: true });
	await expect(music).toBeVisible();
	await expect(effects).toBeVisible();
	await music.fill('0.3');
	await effects.fill('0.45');
	await expect(page.locator('#setting-musicVolume-value')).toHaveText('30%');

	const settings = await page.evaluate(() => window.__game!.settings);
	expect(settings).toMatchObject({ musicVolume: 0.3, sfxVolume: 0.45 });
	const { buses } = await audio(page);
	expect(buses.music).toBeCloseTo(0.3);
	expect(buses.sfx).toBeCloseTo(0.5);

	await page.goto('/?seed=1&skipIntro=1&kingdom=audio-sliders');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => window.__game!.do('openMenu'));
	await expect(page.getByLabel('Music', { exact: true })).toHaveValue('0.3');
	await expect(page.getByLabel('Effects', { exact: true })).toHaveValue('0.45');
});
