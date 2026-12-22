import type { GameContext, GameSystem } from '@core/context';
import { registerCredits } from '@core/credits';
import { registerStrings } from '@core/strings';
import { TEST_FLAGS_ENABLED } from '@core/options';
import { chimeKey } from './cues/chime';
import { AudioEngine, type EngineOptions } from './engine';
import type { Music } from './music';
import { MusicDirector } from './music/director';
import { MUSIC_LOAD_TRIES, MusicLoader } from './music-loader';
import { PadPresses } from './pad';
import { creditedSources } from './samples/sources';
import { panFor } from './spatial';
import { CoinGlints, Footsteps, listenForCues } from './triggers';

/** Loudest an `fx:sound` strength may push a cue, so a big fx:impact stays inside the limiter. */
const MAX_STRENGTH = 1.2;

/**
 * audio/ (#52): owns the one AudioContext, the mixer buses and every sound
 * cue. Any system asks for a sound with `fx:sound`; juice/ maps its feel
 * recipes to cues; the music (music/) follows game state. See README.md.
 */
export function createAudioSystem(options: EngineOptions = {}, pad = new PadPresses()): GameSystem {
	let engine: AudioEngine;
	let director: MusicDirector;
	let glints: CoinGlints;
	let steps: Footsteps;
	let music: Music | null = null;
	let paused = false;
	let disposed = false;
	/** What `audio:waiting` last said, so it is sent only on a change. */
	let waiting: boolean | null = null;
	/** Cinematics holding the music down. Nested requests only release on the last end. */
	const cinematics = new Set<string>();
	const offs: (() => void)[] = [];

	let ctx: GameContext;

	function sendWaiting(): void {
		const now = engine.waitingForGesture;
		if (now === waiting) return;
		waiting = now;
		ctx.bus.emit('audio:waiting', { waiting: now });
	}

	return {
		id: 'audio',
		init(c: GameContext) {
			// The recordings the sound effects and some of the music are made from (#474), for the pause menu's credits.
			registerStrings({ 'credits.sounds': 'The sound effects and some of the music are made from these recordings. Thank you to everyone who shared them.' });
			registerCredits('credits.sounds', creditedSources());
			const rng = c.rng.fork('audio');
			engine = new AudioEngine(c.settings.get(), {
				clock: () => c.time.elapsed,
				random: () => rng.next(),
				key: () => chimeKey(c.kingdom.get().generation),
				...options,
			});
			ctx = c;
			const { bus } = c;
			const key = () => chimeKey(c.kingdom.get().generation);
			director = new MusicDirector(bus, (s, cleared) => music?.setState(s, undefined, cleared));
			glints = new CoinGlints(c, (cue, o) => engine.play(cue, o));
			steps = new Footsteps(c, (cue, o) => engine.play(cue, o));
			// The music starts with the context, on the first gesture. Its code loads
			// then too, so it stays out of the first-load chunk (the brief: music after the title card).
			const musicLoader = new MusicLoader({
				load: () => import('./music'),
				disposed: () => disposed,
				loaded: ({ Music }) => {
					const ac = engine.audioContext!;
					// Built aside and kept only once it has started: a player that throws half-way is never updated
					// each frame. Its throw reaches MusicLoader, which reports it as final.
					const player = new Music(ac, engine.mixer!, { key, perfNow: () => performance.now() });
					try {
						player.setState(director.state, ac.currentTime);
						player.setPaused(paused);
					} catch (err) {
						try {
							player.dispose();
						} catch {
							// Already broken; the first error is the one worth reporting.
						}
						throw err;
					}
					music = player;
				},
				failed: (err, attempt, final) => {
					console.warn(`audio: the music failed to load or start (try ${attempt} of ${MUSIC_LOAD_TRIES}${final ? ', giving up' : ', trying again on the next room'})`, err);
					bus.emit('audio:music-failed', { attempt, final, message: err instanceof Error ? err.message : String(err) });
				},
			});
			engine.whenReady(() => {
				engine.warmCues();
				void musicLoader.start();
			});
			offs.push(
				// A music or sample load that failed tries again on the next room change (#485, #525).
				bus.on('room:entered', () => {
					musicLoader.retry();
					engine.retrySamples();
				}),
				bus.on('fx:sound', ({ cue, position, strength }) =>
					engine.play(cue, { pan: panFor(position, c.entities.player?.position), gain: Math.min(MAX_STRENGTH, strength ?? 1) }),
				),
				...listenForCues(c, (cue, o) => engine.play(cue, o)),
				...glints.offs,
				...steps.offs,
				bus.on('run:started', () => {
					music?.rekey();
					engine.warmCues();
				}),
				bus.on('game:paused', () => {
					paused = true;
					music?.setPaused(true);
				}),
				bus.on('game:resumed', () => {
					paused = false;
					music?.setPaused(false);
				}),
				bus.on('settings:changed', ({ settings }) => engine.setVolumes(settings)),
				// Once every system has subscribed, say whether sound is waiting on a gesture (hud/ hints it for a pad).
				bus.on('game:ready', () => sendWaiting()),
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
			c.debug.expose('music', () => music?.snapshot() ?? { state: director.state, started: false });
			c.debug.action('playCue', ((cue: string) => engine.play(cue)) as never);
			// Dev and Playwright builds only, so the renderer never ships.
			if (TEST_FLAGS_ENABLED) c.debug.action('measureCues', (() => import('./render').then((r) => r.measureCues())) as never);
		},
		frame() {
			// Each fresh pad button tries to start the sound while it waits: a pad sends no DOM event, so the
			// engine's gesture listeners never see one (#418). Polled only while waiting, so a running game reads no pad here.
			if (engine.waitingForGesture && pad.fresh()) engine.padPressed();
			sendWaiting();
			glints.tick();
			steps.tick();
			if (music && engine.state === 'running') {
				// The river's bed is on the effects bus, so it keeps flowing with the music turned off.
				if ((engine.mixer?.level('music') ?? 0) > 0) music.update();
				else music.river.update();
			}
		},
		dispose() {
			disposed = true;
			for (const off of offs) off();
			director.dispose();
			music?.dispose();
			engine.dispose();
		},
	};
}
