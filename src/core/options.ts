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
	/** ?kingdom=name - which save slot to use. Default `default`. */
	kingdom: string;
	/** ?fresh=1 - wipe the kingdom save before booting (tests use this). */
	fresh: boolean;
	/** ?renderer=none - skip WebGL (headless CI without GPU). Simulation still runs. */
	renderer: 'webgl' | 'none';
	/** ?room=id - start in this room instead of the village (debugging). */
	room: string | null;
	/** ?debug=1 - show debug helpers (physics wireframes, fps) where systems support it. */
	debug: boolean;
	/** ?look=amiga - look-dev spike: the Defender of the Crown pixel look. Off in release builds. */
	look: 'default' | 'amiga';
}

/** URL flags are honoured in `vite dev` and in the Playwright build (VITE_E2E=1), never in a release build. */
export const TEST_FLAGS_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_E2E === '1';

export function parseOptions(search: string, allowTestFlags = TEST_FLAGS_ENABLED): GameOptions {
	const p = new URLSearchParams(allowTestFlags ? search : '');
	const flag = (name: string) => ['1', 'true', 'yes', ''].includes(p.get(name) ?? 'no');
	const seedParam = p.get('seed');
	const seed = seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
	return {
		seed,
		skipIntro: flag('skipIntro'),
		kingdom: p.get('kingdom') || 'default',
		fresh: flag('fresh'),
		renderer: p.get('renderer') === 'none' ? 'none' : 'webgl',
		room: p.get('room'),
		debug: flag('debug'),
		look: p.get('look') === 'amiga' ? 'amiga' : 'default',
	};
}
