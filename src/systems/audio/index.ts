import type { GameContext, GameSystem } from '@core/context';
import { TEST_FLAGS_ENABLED } from '@core/options';
import { chimeKey } from './cues/chime';
import { AudioEngine } from './engine';
import { panFor } from './spatial';
import { listenForCues } from './triggers';

/** Loudest an `fx:sound` strength may push a cue, so a big fx:impact stays inside the limiter. */
const MAX_STRENGTH = 1.2;

/**
 * audio/ (#52): owns the one AudioContext, the mixer buses and every sound
 * cue. Any system asks for a sound with `fx:sound`; juice/ maps its feel
 * recipes to cues. See README.md for the catalogue and how to add music.
 */
export function createAudioSystem(): GameSystem {
	let engine: AudioEngine;
	/** Cinematics holding the music down. Nested requests only release on the last end. */
	const cinematics = new Set<string>();
	const offs: (() => void)[] = [];

	return {
		id: 'audio',
		init(c: GameContext) {
			const rng = c.rng.fork('audio');
			engine = new AudioEngine(c.settings.get(), {
				clock: () => c.time.elapsed,
				random: () => rng.next(),
				key: () => chimeKey(c.kingdom.get().generation),
			});
			const { bus } = c;
			offs.push(
				bus.on('fx:sound', ({ cue, position, strength }) =>
					engine.play(cue, { pan: panFor(position, c.entities.player?.position), gain: Math.min(MAX_STRENGTH, strength ?? 1) }),
				),
				...listenForCues(c, (cue, o) => engine.play(cue, o)),
				bus.on('settings:changed', ({ settings }) => engine.setVolumes(settings)),
				bus.on('cinematic:started', ({ id }) => {
					cinematics.add(id);
					engine.duck(true);
				}),
				bus.on('cinematic:ended', ({ id }) => {
					cinematics.delete(id);
					if (cinematics.size === 0) engine.duck(false);
				}),
			);
			c.debug.expose('audio', () => engine.snapshot());
			c.debug.action('playCue', ((cue: string) => engine.play(cue)) as never);
			// Dev and Playwright builds only, so the renderer never ships.
			if (TEST_FLAGS_ENABLED) c.debug.action('measureCues', (() => import('./render').then((r) => r.measureCues())) as never);
		},
		dispose() {
			for (const off of offs) off();
			engine.dispose();
		},
	};
}
