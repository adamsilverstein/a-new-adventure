import type { Settings } from '@core/settings';

/** Every cue and music layer plays into one of these. All three feed `master`. */
export type BusId = 'music' | 'sfx' | 'ui';

/**
 * Fixed trims per bus, so the default settings reproduce M1's loudness: M1
 * played effects straight into `volume`, and `sfxVolume` now defaults to 0.9.
 * Intentional: Effects at 100% drives the bus at 1.11, a little above M1's
 * loudest, and the master limiter catches the peaks.
 */
const TRIM: Record<BusId, number> = { music: 1, sfx: 1 / 0.9, ui: 1 / 0.9 };

/** Music level while a cinematic holds the camera. */
export const DUCK_LEVEL = 0.35;
const DUCK_IN = 0.08;
const DUCK_OUT = 0.25;

export interface BusLevels {
	master: number;
	music: number;
	sfx: number;
	ui: number;
}

/** Bus gains for these settings. The ui bus follows the effects slider. */
export function busLevels(s: Pick<Settings, 'volume' | 'musicVolume' | 'sfxVolume'>): BusLevels {
	return {
		master: clamp01(s.volume),
		music: clamp01(s.musicVolume) * TRIM.music,
		sfx: clamp01(s.sfxVolume) * TRIM.sfx,
		ui: clamp01(s.sfxVolume) * TRIM.ui,
	};
}

/**
 * The bus graph:
 *
 *   music -> duck -\
 *   sfx -----------+-> master -> limiter -> destination
 *   ui ------------/
 *
 * Ducking has its own gain under the music bus, so the music slider and a
 * cinematic never fight over one AudioParam.
 */
export class Mixer {
	readonly master: GainNode;
	private readonly buses: Record<BusId, GainNode>;
	private readonly duckGain: GainNode;
	private levels: BusLevels;
	private ducked = false;

	constructor(
		private readonly ac: BaseAudioContext,
		settings: Pick<Settings, 'volume' | 'musicVolume' | 'sfxVolume'>,
	) {
		this.levels = busLevels(settings);
		this.master = ac.createGain();
		this.master.gain.value = this.levels.master;
		// A gentle limiter so stacked crunches don't clip (unchanged from M1).
		const comp = ac.createDynamicsCompressor();
		comp.threshold.value = -10;
		comp.ratio.value = 6;
		this.master.connect(comp).connect(ac.destination);

		this.duckGain = ac.createGain();
		this.duckGain.connect(this.master);
		const bus = (id: BusId, to: AudioNode) => {
			const g = ac.createGain();
			g.gain.value = this.levels[id];
			g.connect(to);
			return g;
		};
		this.buses = { music: bus('music', this.duckGain), sfx: bus('sfx', this.master), ui: bus('ui', this.master) };
	}

	/** Where a cue or a music layer connects its output. */
	bus(id: BusId): AudioNode {
		return this.buses[id];
	}

	/** Effective level of a bus, master included (0 means skip the voice). */
	level(id: BusId): number {
		return this.levels.master * this.levels[id] * (id === 'music' && this.ducked ? DUCK_LEVEL : 1);
	}

	apply(settings: Pick<Settings, 'volume' | 'musicVolume' | 'sfxVolume'>): void {
		this.levels = busLevels(settings);
		const t = this.ac.currentTime;
		this.master.gain.setTargetAtTime(this.levels.master, t, 0.02);
		for (const id of ['music', 'sfx', 'ui'] as const) this.buses[id].gain.setTargetAtTime(this.levels[id], t, 0.02);
	}

	/** Pull the music down under a cinematic, or bring it back. */
	duck(on: boolean): void {
		if (on === this.ducked) return;
		this.ducked = on;
		this.duckGain.gain.setTargetAtTime(on ? DUCK_LEVEL : 1, this.ac.currentTime, on ? DUCK_IN : DUCK_OUT);
	}

	get isDucked(): boolean {
		return this.ducked;
	}

	snapshot(): BusLevels & { ducked: boolean } {
		return { ...this.levels, ducked: this.ducked };
	}
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
