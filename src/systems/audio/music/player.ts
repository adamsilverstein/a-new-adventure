import type { Mixer } from '../mixer';
import { makeNoise } from '../synth';
import { INSTRUMENTS, roomImpulse } from './instruments';
import { fadeSeconds, LAYERS, layerGains, type MusicState } from './layers';
import { buildScore, type LayerId } from './score';
import { Sequencer } from './sequencer';

/** Seconds of score scheduled ahead of the clock. Covers a dropped frame or two. */
export const LOOKAHEAD = 0.4;
/** Seconds after a fade-out starts that the stem is inaudible, so its notes need not be built. */
const SILENT_AFTER = 5;
/** Overall music level into the bus: about -24 LUFS at the default volumes, under the effects. */
const LEVEL = 2.4;
/** Share of each stem sent to the room reverb. */
const REVERB_SEND = 0.3;

/**
 * The music: four stems of one score on one clock, each through its own gain
 * into the mixer's music bus (which owns the slider and the cinematic duck).
 * `tick` schedules the next slice of score; `setState` crossfades the stems.
 */
export class MusicPlayer {
	readonly sequencer = new Sequencer(buildScore());
	/** Notes handed to WebAudio. Stays put while the music bus is silent. */
	scheduled = 0;
	private ac: BaseAudioContext | null = null;
	private mixer: Mixer | null = null;
	private noise: AudioBuffer | null = null;
	private readonly gains = new Map<LayerId, GainNode>();
	private state: MusicState = { area: 'village', enemies: 0, guardian: false };
	private targets = layerGains(this.state);
	/** When each silent stem was asked to fade out; once it has, its notes are skipped. */
	private readonly silentSince = new Map<LayerId, number>();

	/** Build the graph on a running context and start the score `delay` seconds from now. */
	attach(ac: BaseAudioContext, mixer: Mixer, delay = 0.1): void {
		this.ac = ac;
		this.mixer = mixer;
		this.noise = makeNoise(ac);
		const sum = ac.createGain();
		sum.gain.value = LEVEL;
		// Nothing musical lives under 70 Hz here; cutting it keeps note attacks from thumping.
		const lowCut = ac.createBiquadFilter();
		lowCut.type = 'highpass';
		lowCut.frequency.value = 70;
		sum.connect(lowCut).connect(mixer.bus('music'));
		const reverb = ac.createConvolver();
		reverb.buffer = roomImpulse(ac);
		const send = ac.createGain();
		send.gain.value = REVERB_SEND;
		lowCut.connect(send).connect(reverb).connect(mixer.bus('music'));
		for (const id of LAYERS) {
			if (this.targets[id] <= 0) this.silentSince.set(id, -Infinity);
			const g = ac.createGain();
			g.gain.value = this.targets[id];
			g.connect(sum);
			this.gains.set(id, g);
		}
		this.sequencer.start(ac.currentTime + delay);
	}

	/** Crossfade the stems for a new game state, starting at context time `at` (now by default). */
	setState(state: MusicState, at?: number): void {
		this.state = { ...state };
		const next = layerGains(state);
		const t = at ?? this.ac?.currentTime ?? 0;
		for (const id of LAYERS) {
			const g = this.gains.get(id);
			if (g && next[id] !== this.targets[id]) g.gain.setTargetAtTime(next[id], t, fadeSeconds(id, next[id] > this.targets[id]));
			if (next[id] > 0) this.silentSince.delete(id);
			else if (!this.silentSince.has(id)) this.silentSince.set(id, t);
		}
		this.targets = next;
	}

	/** Schedule the score up to `horizon` seconds ahead. Call every frame; offline renders call it once. */
	tick(horizon = LOOKAHEAD): void {
		const ac = this.ac;
		if (!ac || !this.mixer || !this.noise) return;
		const due = this.sequencer.due(ac.currentTime, horizon);
		// Muted: keep the clock moving, but build nothing.
		if (this.mixer.level('music') <= 0) return;
		for (const { event, time, duration } of due) {
			if (time - (this.silentSince.get(event.layer) ?? Infinity) > SILENT_AFTER) continue;
			INSTRUMENTS[event.voice](ac, this.gains.get(event.layer)!, this.noise, { t: time, dur: duration, notes: event.notes, vel: event.vel });
			this.scheduled++;
		}
	}

	snapshot() {
		const now = this.ac?.currentTime ?? 0;
		return {
			playing: this.ac !== null,
			state: { ...this.state },
			targets: { ...this.targets },
			gains: Object.fromEntries(LAYERS.map((id) => [id, this.gains.get(id)?.gain.value ?? 0])) as Record<LayerId, number>,
			scheduled: this.scheduled,
			...this.sequencer.position(now),
		};
	}
}
