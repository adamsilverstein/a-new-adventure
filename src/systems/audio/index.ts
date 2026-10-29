import type { GameContext, GameSystem } from '@core/context';
import { AudioEngine } from './engine';
import { startMusic } from './music';
import { panFor } from './spatial';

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
	let music: ReturnType<typeof startMusic> | null = null;

	return {
		id: 'audio',
		init(c: GameContext) {
			const rng = c.rng.fork('audio');
			engine = new AudioEngine(c.settings.get(), { clock: () => c.time.elapsed, random: () => rng.next() });
			const { bus } = c;
			offs.push(
				bus.on('fx:sound', ({ cue, position, strength }) =>
					engine.play(cue, { pan: panFor(position, c.entities.player?.position), gain: Math.min(MAX_STRENGTH, strength ?? 1) }),
				),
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
			music = startMusic(c, engine);
			offs.push(...music.offs);
			c.debug.expose('audio', () => engine.snapshot());
			c.debug.expose('music', () => music!.player.snapshot());
			c.debug.action('playCue', ((cue: string) => engine.play(cue)) as never);
		},
		frame() {
			music?.frame();
		},
		dispose() {
			for (const off of offs) off();
			engine.dispose();
		},
	};
}
