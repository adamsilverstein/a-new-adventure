import type { Settings } from '@core/settings';
import { cueDef, CUES, cueTakes, Ladder, nextTake, type CueDef } from './cues';
import { busLevels, Mixer } from './mixer';
import { stringBank, type VoiceId } from './string-bank';
import { makeNoise, Synth } from './synth';
import { VoicePool } from './voices';

/** Cues sounding at once before the oldest is cut. M1 play rarely passes eight. */
export const MAX_VOICES = 24;

/** How loud a low-priority cue plays while any other cue sounds. */
const UNDER = 0.5;

/** Pan is equal-power, which puts a centred mono voice at -3 dB per side. This puts it back at M1's level. */
const PAN_MAKEUP = Math.SQRT2;

type Volumes = Pick<Settings, 'volume' | 'musicVolume' | 'sfxVolume'>;

export interface EngineOptions {
	/** Where to listen for the unlocking gesture. Null in tests and offline renders. */
	target?: EventTarget | null;
	/** Builds the context. Defaults to the browser's AudioContext; an OfflineAudioContext renders to a buffer. */
	create?: () => BaseAudioContext | null;
	/** True when `create` makes an OfflineAudioContext, which plays without a gesture. */
	offline?: boolean;
	/** Seconds for pitch ladders (the game clock, so hit-stop holds the step). Defaults to the context clock. */
	clock?: () => number;
	/** Semitones the keyed cues (the heirloom chime) are transposed by: the current generation's key. */
	key?: () => number;
	/** Noise and scatter source for the synth in [0, 1). Defaults to Math.random; offline renders seed it. */
	noise?: () => number;
	/** Pitch jitter source in [0, 1). */
	random?: () => number;
	warn?: (message: string) => void;
	/** Build the mixer's hall. Off for the cue measurements. */
	hall?: boolean;
}

export interface PlayOptions {
	/** -1 (left) to 1 (right). */
	pan?: number;
	/** Loudness multiplier, 1 is the cue as designed. */
	gain?: number;
	/** Extra pitch multiplier on top of the cue's own variation. */
	pitch?: number;
	/** Seconds ahead of now to start (offline renders lay cues out on a timeline). */
	delay?: number;
	/** Play this take instead of the next in rotation (renders and tests). */
	take?: number;
}

/**
 * The one AudioContext and everything on it: the mixer, the voice limit and
 * the cue catalogue. Without WebAudio (tests, old browsers) `play` still
 * counts, so the debug hook reads the same either way.
 */
export class AudioEngine {
	/** Plays requested per cue, whether or not they sounded. */
	readonly counts: Record<string, number> = {};
	/** Cues that actually reached the speakers. */
	sounded = 0;
	readonly voices = new VoicePool(MAX_VOICES);
	/** The take each varied cue played last, so the next play is a different one. */
	readonly lastTake = new Map<string, number>();
	private readonly unknown = new Set<string>();
	private readonly ladders = new Map<string, Ladder>();
	private readonly lastPlayed = new Map<string, number>();
	private readonly ready: ((ac: BaseAudioContext, mixer: Mixer) => void)[] = [];
	private ac: BaseAudioContext | null = null;
	private mix: Mixer | null = null;
	private noise: AudioBuffer | null = null;
	private volumes: Volumes;
	private ducked = false;
	private warmedKey: number | null = null;
	private readonly target: EventTarget | null;
	private readonly unlock = () => {
		const ac = this.context();
		if (ac && 'resume' in ac && ac.state === 'suspended') void (ac as AudioContext).resume();
	};

	constructor(
		volumes: Volumes,
		private readonly opts: EngineOptions = {},
	) {
		this.volumes = { volume: volumes.volume, musicVolume: volumes.musicVolume, sfxVolume: volumes.sfxVolume };
		this.target = opts.target === undefined ? (typeof window === 'undefined' ? null : window) : opts.target;
		this.target?.addEventListener('pointerdown', this.unlock);
		this.target?.addEventListener('keydown', this.unlock);
	}

	get state(): AudioContextState | 'unavailable' {
		if (this.ac) return this.ac.state;
		return (this.opts.create ? true : audioContextCtor()) ? 'suspended' : 'unavailable';
	}

	/** The context, once a gesture or a play has made it. Music layers (#67) build on it. */
	get audioContext(): BaseAudioContext | null {
		return this.ac;
	}

	get mixer(): Mixer | null {
		return this.mix;
	}

	/**
	 * Run `fn` once the context and mixer exist (at once if they already do).
	 * Music layers (#67) build their nodes here, after the first gesture.
	 */
	whenReady(fn: (ac: BaseAudioContext, mixer: Mixer) => void): void {
		if (this.ac && this.mix) fn(this.ac, this.mix);
		else this.ready.push(fn);
	}

	setVolumes(v: Volumes): void {
		this.volumes = { volume: v.volume, musicVolume: v.musicVolume, sfxVolume: v.sfxVolume };
		this.mix?.apply(this.volumes);
	}

	duck(on: boolean): void {
		this.ducked = on;
		this.mix?.duck(on);
	}

	/** Play cue `id`. Unknown ids warn once and do nothing else; repeats inside the cue's `minGap` are dropped. */
	play(id: string, o: PlayOptions = {}): void {
		const def = cueDef(id);
		if (!def) {
			if (!this.unknown.has(id)) {
				this.unknown.add(id);
				(this.opts.warn ?? console.warn)(`audio: unknown cue "${id}". Add it to systems/audio/cues.ts and README.md.`);
			}
			return;
		}
		const now = this.opts.clock?.() ?? this.ac?.currentTime ?? 0;
		if (def.minGap) {
			const last = this.lastPlayed.get(id);
			if (last !== undefined && now >= last && now - last < def.minGap) return;
			this.lastPlayed.set(id, now);
		}
		this.counts[id] = (this.counts[id] ?? 0) + 1;
		const random = this.opts.random ?? Math.random;
		let pitch: number;
		if (def.ladder) {
			let ladder = this.ladders.get(id);
			if (!ladder) this.ladders.set(id, (ladder = new Ladder()));
			pitch = ladder.next(def.ladder, now, random() * 2 - 1);
		} else {
			pitch = 1 + (random() * 2 - 1) * def.jitter;
		}
		if (def.keyed && this.opts.key) pitch *= Math.pow(2, this.opts.key() / 12);
		pitch *= o.pitch ?? 1;
		const takes = cueTakes(def);
		let take = 0;
		if (takes.length > 1) {
			take = o.take === undefined ? nextTake(takes.length, this.lastTake.get(id), random()) : Math.max(0, Math.min(takes.length - 1, Math.floor(o.take)));
			this.lastTake.set(id, take);
		}

		const ac = this.context();
		const mix = this.mix;
		if (!ac || !mix || !this.noise) return;
		if (!this.opts.offline && ac.state !== 'running') return;
		if (mix.level(def.bus) <= 0) return;
		const low = def.priority === 'low';
		if (low && this.voices.full(ac.currentTime)) return;
		const gain = (o.gain ?? 1) * (low && this.voices.busy(ac.currentTime) ? UNDER : 1);

		const t = ac.currentTime + (o.delay ?? 0);
		const voiceGain = ac.createGain();
		voiceGain.gain.value = PAN_MAKEUP;
		const panner = ac.createStereoPanner();
		panner.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0));
		voiceGain.connect(panner).connect(mix.bus(def.bus));
		const send = def.wet ? mix.send(def.bus) : null;
		if (send) {
			const wet = ac.createGain();
			wet.gain.value = def.wet!;
			panner.connect(wet).connect(send);
		}
		const synth = new Synth(ac, this.noise, voiceGain, this.opts.noise);
		takes[take]!(synth, t, pitch, gain);
		this.sounded++;
		this.voices.add(
			{
				cue: id,
				end: synth.end,
				low,
				stop: () => {
					const now = ac.currentTime;
					voiceGain.gain.setTargetAtTime(0, now, 0.005);
					synth.stopAll(now + 0.03);
				},
			},
			ac.currentTime,
		);
	}

	/**
	 * Render ahead the guitar notes of the cues played on strings, in the
	 * current key, so a room clear or a new heir never waits on one. Each
	 * cue is played once into a stand-in that only notes its plucks and
	 * swallows everything else.
	 */
	warmCues(): void {
		const ac = this.ac;
		if (!ac) return;
		const key = this.opts.key?.() ?? 0;
		if (key === this.warmedKey) return;
		this.warmedKey = key;
		const notes = new Map<VoiceId, number[]>();
		const pluck = (_t: number, voice: VoiceId, hz: number) => notes.set(voice, [...(notes.get(voice) ?? []), hz]);
		const listen = new Proxy({} as Synth, { get: (_, prop) => (prop === 'pluck' ? pluck : prop === 'random' ? () => 0.5 : nothing) });
		for (const def of Object.values(CUES) as CueDef[]) {
			if (!def.strings) continue;
			for (const play of cueTakes(def)) {
				try {
					play(listen, 0, def.keyed ? Math.pow(2, key / 12) : 1, 1);
				} catch {
					// A cue that can't play into the stand-in just isn't warmed; it renders when it plays.
				}
			}
		}
		const bank = stringBank(ac);
		for (const [voice, hzs] of notes) bank.warm(voice, hzs);
	}

	snapshot() {
		this.voices.prune(this.ac?.currentTime ?? 0);
		return {
			state: this.state,
			counts: { ...this.counts },
			sounded: this.sounded,
			voices: this.voices.size,
			maxVoices: this.voices.max,
			stolen: this.voices.stolen,
			unknown: [...this.unknown],
			buses: this.mix?.snapshot() ?? { ...busLevels(this.volumes), ducked: this.ducked },
			/** The guitars' rendered notes (#262): how many the worker made ahead and how many had to render inline. */
			strings: this.ac ? stringBank(this.ac).snapshot() : null,
		};
	}

	dispose(): void {
		this.target?.removeEventListener('pointerdown', this.unlock);
		this.target?.removeEventListener('keydown', this.unlock);
		this.voices.clear();
		if (this.ac) stringBank(this.ac).dispose();
		if (this.ac && !this.opts.offline && 'close' in this.ac) void (this.ac as AudioContext).close();
		this.ac = null;
		this.mix = null;
	}

	private context(): BaseAudioContext | null {
		if (this.ac) return this.ac;
		try {
			if (this.opts.create) this.ac = this.opts.create();
			else {
				const Ctor = audioContextCtor();
				this.ac = Ctor ? new Ctor() : null;
			}
		} catch {
			this.ac = null;
		}
		if (!this.ac) return null;
		this.mix = new Mixer(this.ac, this.volumes, { hall: this.opts.hall });
		this.mix.duck(this.ducked);
		this.noise = makeNoise(this.ac, this.opts.noise);
		for (const fn of this.ready.splice(0)) fn(this.ac, this.mix);
		return this.ac;
	}
}

/**
 * Swallows anything a cue does besides plucking while its notes are being
 * listed: every property and call gives itself back, and it reads as 0 in
 * arithmetic, so cues that build raw nodes (`s.ac.createBiquadFilter()...`) run through.
 */
const nothing: unknown = new Proxy(function () {}, {
	get: (_, prop) => (prop === Symbol.toPrimitive ? () => 0 : nothing),
	set: () => true,
	apply: () => nothing,
});

function audioContextCtor(): typeof AudioContext | null {
	const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
	return g.AudioContext ?? g.webkitAudioContext ?? null;
}
