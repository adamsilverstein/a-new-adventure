import type { Mixer } from '../mixer';
import { makeNoise, Synth } from '../synth';
import { bubble } from '../water';
import type { MusicState } from './mix';
import { LOOKAHEAD } from './sequencer';

/** The river bed's level at full, on the effects bus. Under the music, not over it. */
export const RIVER_LEVEL = 0.1;
/** Its level while the troll fights, so the fight reads over the water. */
export const RIVER_FIGHT_LEVEL = 0.6;
/** Bubbles a second, on average. */
const BUBBLE_RATE = 4;
/** Seconds of silence after leaving before the bed's sources are stopped. */
const IDLE_AFTER = 4;

/** The bed's level for a state: the river's rooms only, lower in a fight, gone while mourning. */
export function riverLevel(s: MusicState): number {
	if (s.area !== 'river' || s.mourning) return 0;
	return RIVER_LEVEL * (s.guardian || s.enemies > 0 ? RIVER_FIGHT_LEVEL : 1);
}

/**
 * The river's ambience bed (#283, D48 keeps one for the river): moving water
 * built in code. A low rush of filtered noise whose colour drifts slowly, a
 * brighter babble over it that swells and falls like water over stones, and
 * bubbles popping left and right. It runs on the effects bus, so the music
 * slider never silences the river, and builds its sources only while it
 * can be heard.
 */
export class RiverBed {
	private readonly out: GainNode;
	private readonly noise: AudioBuffer;
	private readonly random: () => number;
	private sources: AudioScheduledSourceNode[] = [];
	private nodes: AudioNode[] = [];
	private target = 0;
	private nextBubble = 0;
	private quietSince: number | null = null;
	bubbles = 0;

	constructor(
		private readonly ac: BaseAudioContext,
		mixer: Mixer,
		opts: { noise?: () => number } = {},
	) {
		this.random = opts.noise ?? Math.random;
		this.noise = makeNoise(ac, this.random);
		this.out = ac.createGain();
		this.out.gain.value = 0;
		this.out.connect(mixer.bus('sfx'));
	}

	get running(): boolean {
		return this.sources.length > 0;
	}

	setState(state: MusicState, at = this.ac.currentTime): void {
		const next = riverLevel(state);
		if (next === this.target) return;
		if (next > 0 && !this.running) this.start(at);
		this.out.gain.setTargetAtTime(next, at, next > this.target ? 0.8 : 1.2);
		this.target = next;
		this.quietSince = next > 0 ? null : at;
	}

	/** Schedule bubbles a lookahead ahead, and stop the sources once the bed has faded out. */
	update(now = this.ac.currentTime): void {
		if (!this.running) return;
		if (this.target === 0) {
			if (this.quietSince !== null && now - this.quietSince > IDLE_AFTER) this.stop(now);
			return;
		}
		this.nextBubble = Math.max(this.nextBubble, now);
		while (this.nextBubble < now + LOOKAHEAD) {
			const t = this.nextBubble;
			const pan = this.ac.createStereoPanner();
			pan.pan.value = (this.random() * 2 - 1) * 0.75;
			pan.connect(this.out);
			const s = new Synth(this.ac, this.noise, pan, this.random);
			bubble(s, t, 520 * Math.pow(4.5, this.random()), 0.025 + 0.035 * this.random(), 0.025 + 0.05 * this.random());
			this.bubbles++;
			// Poisson: bubbles come in clumps and lulls, never on a beat.
			this.nextBubble = t + -Math.log(1 - this.random() * 0.98) / BUBBLE_RATE;
		}
	}

	snapshot() {
		return { level: this.target, running: this.running, bubbles: this.bubbles };
	}

	dispose(): void {
		this.stop(this.ac.currentTime);
		this.out.disconnect();
	}

	private start(at: number): void {
		const ac = this.ac;
		const water = makeWaterNoise(ac, this.random);
		const lfo = (hz: number, depth: number, param: AudioParam) => {
			const osc = ac.createOscillator();
			osc.frequency.value = hz;
			const g = ac.createGain();
			g.gain.value = depth;
			osc.connect(g).connect(param);
			this.sources.push(osc);
			this.nodes.push(g);
			return osc;
		};
		// The rush: low and wide, its colour drifting over about ten seconds.
		const rush = ac.createBufferSource();
		rush.buffer = water;
		rush.loop = true;
		const hp = ac.createBiquadFilter();
		hp.type = 'highpass';
		hp.frequency.value = 90;
		const lp = ac.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 650;
		lfo(0.09, 220, lp.frequency);
		const rushGain = ac.createGain();
		rushGain.gain.value = 0.9;
		rush.connect(hp).connect(lp).connect(rushGain).connect(this.out);
		// The babble: a brighter band wandering in pitch, swelling and falling.
		const babble = ac.createBufferSource();
		babble.buffer = water;
		babble.loop = true;
		babble.playbackRate.value = 1.13;
		const bp = ac.createBiquadFilter();
		bp.type = 'bandpass';
		bp.frequency.value = 1500;
		bp.Q.value = 0.9;
		lfo(0.31, 520, bp.frequency);
		const babbleGain = ac.createGain();
		babbleGain.gain.value = 0.28;
		lfo(1.7, 0.12, babbleGain.gain);
		lfo(0.23, 0.08, babbleGain.gain);
		babble.connect(bp).connect(babbleGain).connect(this.out);
		rush.start(at);
		babble.start(at, 1.7);
		for (const s of this.sources) if (s !== rush && s !== babble) s.start(at);
		this.sources.push(rush, babble);
		this.nodes.push(hp, lp, rushGain, bp, babbleGain);
	}

	private stop(at: number): void {
		for (const s of this.sources) {
			try {
				s.stop(at);
			} catch {
				// Already stopped.
			}
		}
		for (const n of this.nodes) n.disconnect();
		this.sources = [];
		this.nodes = [];
		this.quietSince = null;
	}
}

/** Six seconds of stereo noise, a little darker than white and different each side, for the bed to loop. */
function makeWaterNoise(ac: BaseAudioContext, random: () => number): AudioBuffer {
	const fade = Math.floor(ac.sampleRate * 0.05);
	const len = Math.floor(ac.sampleRate * 6);
	const buf = ac.createBuffer(2, len - fade, ac.sampleRate);
	for (let ch = 0; ch < 2; ch++) {
		const raw = new Float32Array(len);
		let lp = 0;
		for (let i = 0; i < len; i++) {
			lp += 0.35 * (random() * 2 - 1 - lp);
			raw[i] = lp * 2;
		}
		// The head fades in over the tail that would follow the loop point, so the loop is seamless.
		const d = buf.getChannelData(ch);
		for (let i = 0; i < len - fade; i++) d[i] = i < fade ? raw[i]! * (i / fade) + raw[len - fade + i]! * (1 - i / fade) : raw[i]!;
	}
	return buf;
}
