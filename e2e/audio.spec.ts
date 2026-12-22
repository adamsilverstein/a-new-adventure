import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';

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

test('smashing a pot asks audio/ for its smash cue, and only audio/ makes a context', async ({ page }) => {
	await countContexts(page);
	await bootGame(page, 'audio-smash');
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => ((window.__game as unknown as { audio: AudioState }).audio.counts['smash-pot'] ?? 0) >= 1);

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

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=audio-sliders');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => window.__game!.do('openMenu'));
	await expect(page.getByLabel('Music', { exact: true })).toHaveValue('0.3');
	await expect(page.getByLabel('Effects', { exact: true })).toHaveValue('0.45');
});

test('opening the inherited chest plays the heirloom chime', async ({ page }) => {
	await bootGame(page, 'audio-chime');
	await page.evaluate(() => {
		const g = window.__game as unknown as {
			ctx: { entities: { player: { teleport(p: object): void }; interactables: { all(): { id: string; position(): { x: number; z: number } }[] } } };
		};
		const chest = g.ctx.entities.interactables.all().find((i) => i.id.endsWith('inherited-chest'))!;
		const { x, z } = chest.position();
		g.ctx.entities.player.teleport({ x: x + 0.8, y: 0, z });
	});
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	await page.waitForFunction(() => window.__game!.events.includes('note:shown'));
	const a = await audio(page);
	// The chest and its note both ask; the chime's minGap plays it once.
	expect(a.counts['heirloom-chime']).toBe(1);
	expect(a.counts['chest-open']).toBe(1);
});

/**
 * Quietest peak a cue may have at the loudest settings (#219), so a new cue
 * can't land lost under the rest: -16 dB for effects, -20 dB for menu ticks.
 * Set from readings taken after the compressor has settled (#416); the
 * quietest effect, `sparkle`, reads about -14.5 dB. A cue meant to sit under
 * everything has its own floor: the coin glint, and footsteps at about -20 dB.
 */
const PEAK_FLOOR = { sfx: 0.16, ui: 0.1, music: 0.1 };
const QUIET_FLOOR: Record<string, number> = { 'coin-glint': 0.1 };
const STEP_FLOOR = 0.05;
const floorOf = (cue: string, bus: keyof typeof PEAK_FLOOR) => QUIET_FLOOR[cue] ?? (cue.startsWith('step-') ? STEP_FLOOR : PEAK_FLOOR[bus]);

test('every cue renders inside its length budget, never clips and is loud enough to hear', async ({ page }) => {
	test.setTimeout(60_000);
	await bootGame(page, 'audio-measure', 'renderer=none');
	const cues = await page.evaluate(() => window.__game!.do('measureCues') as Promise<{ cue: string; bus: 'sfx' | 'ui' | 'music'; peak: number; length: number; maxLength: number }[]>);
	expect(cues.length).toBeGreaterThan(20);
	for (const c of cues) {
		expect.soft(c.peak, `${c.cue} peak`).toBeLessThan(0.99);
		expect.soft(c.peak, `${c.cue} is too quiet for its bus`).toBeGreaterThan(floorOf(c.cue, c.bus));
		expect.soft(c.length, `${c.cue} length`).toBeLessThanOrEqual(c.maxLength);
	}
});

interface MusicSnap {
	state: { area: string; enemies: number; guardian: boolean };
	gains: Record<string, number>;
	levels: Record<string, number>;
	notes: number;
	key: number;
}
const music = (page: Page) => page.evaluate(() => (window.__game as unknown as { music: MusicSnap }).music);

test('music follows the game: forest raises exploration, enemies bring the drums within a second, the slider mutes it', async ({ page }) => {
	test.setTimeout(60_000);
	await bootGame(page, 'audio-music', 'renderer=none');
	// The first key press starts the context, and the music with it. F10 does nothing in the game (Shift dashes, and could carry the heir out of forest-edge).
	await page.keyboard.press('F10');
	await page.waitForFunction(() => ((window.__game as unknown as { music: MusicSnap }).music.notes ?? 0) > 0);
	expect((await music(page)).levels.melody).toBeGreaterThan(0.5);

	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge'));
	await page.waitForFunction(() => (window.__game as unknown as { music: MusicSnap }).music.levels.explore > 0.6);
	const inForest = await music(page);
	expect(inForest.state.area).toBe('forest');
	expect(inForest.gains.waltz).toBe(0);

	// Timed inside the page, so Playwright round-trips on a loaded machine don't count (thanks, village).
	const ms = await page.evaluate(
		() =>
			new Promise<number>((done) => {
				const g = window.__game as unknown as { music: MusicSnap; do(a: string, ...args: unknown[]): unknown };
				const start = performance.now();
				g.do('spawnEnemy', 'rusher', 3, 3);
				const poll = () => (g.music.levels.combat > 0.8 || performance.now() - start > 5_000 ? done(performance.now() - start) : requestAnimationFrame(poll));
				poll();
			}),
	);
	expect(ms).toBeLessThan(1_000);

	await page.evaluate(() => window.__game!.do('setSettings', { musicVolume: 0 }));
	expect((await audio(page)).buses.music).toBe(0);
	const before = (await music(page)).notes;
	await page.waitForTimeout(800);
	expect((await music(page)).notes).toBe(before);
});

test('the guitars render their notes ahead in a worker, so a note is ready when it is scheduled (#262)', async ({ page }) => {
	test.setTimeout(60_000);
	await bootGame(page, 'audio-strings', 'renderer=none');
	await page.keyboard.press('F10');
	type Strings = { notes: number; ahead: number; inline: number; pending: number; worker: boolean };
	type StringsHook = { audio: { strings: Strings | null }; music: MusicSnap };
	const snap = () => page.evaluate(() => ({ ...(window.__game as unknown as StringsHook).audio.strings!, played: (window.__game as unknown as StringsHook).music.notes }));
	// The notes scheduled before the worker has answered render on the main thread. How many is down to the machine, so count from here.
	await page.waitForFunction(() => {
		const s = (window.__game as unknown as StringsHook).audio.strings;
		return !!s && s.ahead > 20 && s.pending === 0;
	});
	const warm = await snap();
	expect(warm.worker).toBe(true);
	expect(warm.notes).toBeGreaterThan(20);
	// Loose, as the count is the machine's (2 to 13 seen over 20 runs), but late warming would render most notes inline.
	expect(warm.inline).toBeLessThan(warm.ahead / 2);
	// The forest brings in the rest of the guitars.
	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge'));
	await page.waitForFunction((n) => (window.__game as unknown as StringsHook).music.notes >= n + 20, warm.played);
	expect(await snap()).toMatchObject({ worker: true, pending: 0, inline: warm.inline });
});

test('the river brings in its own music layer and its water bed, and leaving lets them go (#283)', async ({ page }) => {
	test.setTimeout(60_000);
	await bootGame(page, 'audio-river', 'renderer=none');
	await page.keyboard.press('F10');
	await page.waitForFunction(() => ((window.__game as unknown as { music: MusicSnap }).music.notes ?? 0) > 0);
	type RiverSnap = MusicSnap & { river: { level: number; running: boolean; bubbles: number } };
	const snap = () => page.evaluate(() => (window.__game as unknown as { music: RiverSnap }).music);
	expect((await snap()).river.running).toBe(false);

	await page.evaluate(() => window.__game!.do('enterRoom', 'bridge-foot'));
	await page.waitForFunction(() => (window.__game as unknown as { music: RiverSnap }).music.river.bubbles > 3);
	const atRiver = await snap();
	expect(atRiver.state.area).toBe('river');
	expect(atRiver.river.running).toBe(true);
	// Its music is the code-built river until the recorded instruments have loaded, then the guitar and klezmer blend (#474).
	await page.waitForFunction(() => (window.__game as unknown as { music: { recorded: boolean } }).music.recorded);
	expect((await snap()).gains).toMatchObject({ river: 0, explore: 0, riverBed: 1, riverGuest: 1 });
	expect(atRiver.river.level).toBeGreaterThan(0);

	// The bed is on the effects bus: the music slider leaves the river running.
	await page.evaluate(() => window.__game!.do('setSettings', { musicVolume: 0 }));
	const bubbles = (await snap()).river.bubbles;
	await page.waitForFunction((n) => (window.__game as unknown as { music: RiverSnap }).music.river.bubbles > n + 2, bubbles);

	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge'));
	await page.waitForFunction(() => (window.__game as unknown as { music: RiverSnap }).music.river.level === 0);
	expect((await snap()).gains).toMatchObject({ river: 0, riverBed: 0, riverGuest: 0 });
});

test('the Old Stag fight plays its cues, with no unknown ones (QA H4)', async ({ page }) => {
	test.setTimeout(60_000);
	const warnings: string[] = [];
	page.on('console', (m) => m.text().includes('unknown cue') && warnings.push(m.text()));
	await bootGame(page, 'audio-guardian', 'room=guardian-glade&renderer=none');
	// Unlock audio with a key no action uses (Shift dashes, which could carry the heir out of the glade).
	await page.keyboard.press('F10');
	await page.evaluate(() => window.__game!.do('spawnGuardian', 'old-stag', 0, 0));
	// Once the recorded instruments have loaded, its music is the guitar with the violin as guest, over the drums (#474).
	await page.waitForFunction(() => {
		const m = (window.__game as unknown as { music: MusicSnap & { recorded?: boolean } }).music;
		return m.recorded === true && m.state.guardian;
	});
	expect((await music(page)).gains).toMatchObject({ combat: 1, guardianBed: 1, trollGuest: 0, pad: 0, explore: 0 });
	expect((await music(page)).gains.stagGuest).toBeGreaterThan(0);
	// Stand still: the stag circles, then telegraphs a charge or a sweep.
	await page.waitForFunction(
		() => {
			const c = (window.__game as unknown as { audio: AudioState }).audio.counts;
			return (c['guardian-paw'] ?? 0) + (c['guardian-snort'] ?? 0) > 0;
		},
		undefined,
		{ timeout: 30_000 },
	);
	// Bring it low through combat/, the way guardian.spec does: with #119's guard a hit only lands in full
	// in an opening (dazed or recovering), so step the fight and strike in those. It kneels and the choice opens.
	await page.evaluate(() => {
		const g = window.__game as unknown as {
			guardian: { x: number; z: number; state: string } | null;
			emit(t: string, p: object): void;
			do(a: string, ...args: unknown[]): unknown;
			step(n: number): void;
			ctx: { entities: { player: { teleport(p: object): void } } };
		};
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'recover' || state === 'dazed') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	const a = await audio(page);
	expect(a.counts['guardian-kneel']).toBe(1);
	expect(a.unknown).toEqual([]);
	expect(warnings).toEqual([]);
});
