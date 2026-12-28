/**
 * Boot options from the URL. Used by Playwright and for reproducing bugs.
 * Test-only: shipped builds ignore every query flag, so a shared link can't
 * wipe or redirect a player's kingdom save.
 */
export interface GameOptions {
	/** ?seed=123 - seeds ctx.rng. Random when absent. */
	seed: number;
	/** ?skipIntro=1 - skip the generation card and give control at once. */
	skipIntro: boolean;
	/** The title screen (#580) comes up before the first run, and play waits for its `title:closed`. Off with skipIntro, or ?title=0. */
	title: boolean;
	/** ?kingdom=name - which save slot to use. Default `default`. */
	kingdom: string;
	/** ?fresh=1 - wipe the kingdom save before booting (tests use this). */
	fresh: boolean;
	/** ?renderer=none - skip WebGL (headless CI without GPU). Simulation still runs. */
	renderer: 'webgl' | 'none';
	/** ?room=id - start in this room instead of the village (debugging). */
	room: string | null;
	/**
	 * ?resume=1 or ?resume=0 - whether a closed tab or a reload comes back to the same room (#830). Always for a player; the
	 * Playwright build starts in the village unless asked, as most specs that reload expect.
	 */
	resume: boolean;
	/** ?debug=1 - show debug helpers (physics wireframes, fps) where systems support it. */
	debug: boolean;
	/**
	 * ?quality=auto or ?quality=0..5 - the quality step (#460): `auto` steps down while frames run long, a
	 * number holds that level. The Playwright build holds 0 unless asked, so software GL on a busy runner
	 * never changes what a test or a shot sees.
	 */
	quality: 'auto' | number;
	/** ?air=1 - draw the light and air (#573) even without a GPU, where the game otherwise keeps the plain light. */
	air: boolean;
}

/** Levels in quality.ts's ladder; a ?quality= past the last is ignored. */
const QUALITY_LEVEL_COUNT = 6;

/** URL flags are honoured in `vite dev` and in the Playwright build (VITE_E2E=1), never in a release build. */
export const TEST_FLAGS_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_E2E === '1';

export function parseOptions(search: string, allowTestFlags = TEST_FLAGS_ENABLED, e2eBuild = import.meta.env.VITE_E2E === '1'): GameOptions {
	const p = new URLSearchParams(allowTestFlags ? search : '');
	const flag = (name: string) => ['1', 'true', 'yes', ''].includes(p.get(name) ?? 'no');
	const seedParam = p.get('seed');
	const seed = seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
	return {
		seed,
		skipIntro: flag('skipIntro'),
		title: !flag('skipIntro') && p.get('title') !== '0',
		kingdom: p.get('kingdom') || 'default',
		fresh: flag('fresh'),
		renderer: p.get('renderer') === 'none' ? 'none' : 'webgl',
		room: p.get('room'),
		resume: p.has('resume') ? flag('resume') : !e2eBuild,
		debug: flag('debug'),
		air: flag('air'),
		quality: parseQuality(p.get('quality'), e2eBuild),
	};
}

function parseQuality(value: string | null, e2eBuild: boolean): 'auto' | number {
	if (value === 'auto') return 'auto';
	const level = Number(value);
	if (value !== null && value !== '' && Number.isInteger(level) && level >= 0 && level < QUALITY_LEVEL_COUNT) return level;
	return e2eBuild ? 0 : 'auto';
}
