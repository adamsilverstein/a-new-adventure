/** Boot options from the URL. Used by Playwright and for reproducing bugs. */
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
}

export function parseOptions(search: string): GameOptions {
	const p = new URLSearchParams(search);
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
	};
}
