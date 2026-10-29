import { DEFAULT_SETTINGS } from '@core/settings';
import { Mixer } from '../mixer';
import type { MusicState } from './layers';
import { MusicPlayer } from './player';

/** A game state the render switches to at `at` seconds. */
export interface Cue {
	at: number;
	state: MusicState;
}

/**
 * Render the music offline through a timeline of game states, for PR samples
 * and listening without playing. Dev and tool use only: the game never
 * imports this. `currentTime` is pinned while scheduling, as in ../render.ts.
 */
export async function renderMusic(cues: Cue[], seconds: number, sampleRate = 44100): Promise<AudioBuffer> {
	const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
	let now = 0;
	Object.defineProperty(ac, 'currentTime', { get: () => now });
	Object.defineProperty(ac, 'state', { get: () => 'running' });
	const player = new MusicPlayer();
	const sorted = [...cues].sort((a, b) => a.at - b.at);
	if (sorted[0]?.at === 0) player.setState(sorted.shift()!.state);
	player.attach(ac, new Mixer(ac, DEFAULT_SETTINGS), 0);
	const step = 0.1;
	for (now = 0; now < seconds; now += step) {
		while (sorted.length && sorted[0]!.at <= now) player.setState(sorted.shift()!.state, now);
		player.tick(step);
	}
	return ac.startRendering();
}
