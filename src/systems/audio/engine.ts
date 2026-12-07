import type { Settings } from '@core/settings';
import { prefetchSamples, sampleBank } from './samples/bank';
import { cueDef, CUES, cueTakes, Ladder, nextTake, type CueDef } from './cues';
import { busLevels, HUSH_OUT, Mixer } from './mixer';
import { stringBank, type VoiceId } from './string-bank';
import { makeNoise, Synth } from './synth';
import { VoicePool } from './voices';

/** Cues sounding at once before the oldest is cut. M1 play rarely passes eight. */
export const MAX_VOICES = 24;

/** How loud a low-priority cue plays while any other cue sounds. */
const UNDER = 0.5;

/** Pan is equal-power, which puts a centred mono voice at -3 dB per side. This puts it back at M1's level. */
const PAN_MAKEUP = Math.SQRT2;

/**
 * Events that may start the sound. From touch, a finger going down is not a
 * user activation and lifting it is, so the releases are listed too (#413).
 */
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

/** Seconds from the page hiding to the context suspending: the mixer's fade-out, run to silence. */
export const HIDE_FADE = HUSH_OUT * 5;

type Volumes = Pick<Settings, 'volume' | 'musicVolume' | 'sfxVolume'>;

export interface EngineOptions {
	/** Where to listen for the unlocking gesture and `visibilitychange`. Null in tests and offline renders. */
	target?: EventTarget | null;
	/** Whether the page is hidden. Defaults to the document's visibility. */
	hidden?: () => boolean;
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
	/** Where `visibilitychange` fires: the target's document, when it is a window. */
	private readonly page: EventTarget | null;
	private armed = false;
	/** The context has run, so a page shown again may resume it without waiting for a gesture. */
	private unlocked = false;
	/** Suspended for a hidden page (or fading towards it) by us, not stopped by the browser. */
	private asleep = false;
	private sleepTimer: ReturnType<typeof setTimeout> | null = null;

	/** One gesture's try at starting the context. Stays armed until the context reports `running`. */
	private readonly unlock = () => {
		const ac = this.context();
		if (!ac || !('resume' in ac)) return;
		if (ac.state === 'running') this.settle();
		else void (ac as AudioContext).resume().then(this.onState, () => {});
	};

	private readonly onState = () => {
		const ac = this.ac;
		if (!ac || ac.state === 'closed') return;
		if (ac.state === 'running') this.settle();
		// Stopped by the browser (iOS "interrupted"): the next gesture starts it again.
		else if (!this.asleep) this.arm();
	};

	private readonly onVisibility = () => {
		if (this.isHidden()) this.sleep();
		else this.wake();
	};

	constructor(
		volumes: Volumes,
		private readonly opts: EngineOptions = {},
	) {
		this.volumes = { volume: volumes.volume, musicVolume: volumes.musicVolume, sfxVolume: volumes.sfxVolume };
		this.target = opts.target === undefined ? (typeof window === 'undefined' ? null : window) : opts.target;
		this.page = (this.target as Partial<Window> | null)?.document ?? this.target;
		this.arm();
		this.page?.addEventListener('visibilitychange', this.onVisibility);
		if (!opts.offline && typeof window !== 'undefined') prefetchSamples();
	}

	/**
	 * True until a gesture has started the context: what the player hears is
	 * nothing, and only a key, click or tap is sure to change that. False
	 * without WebAudio, where no gesture would help.
	 */
	get waitingForGesture(): boolean {
		return !this.unlocked && !this.opts.offline && this.state !== 'unavailable' && this.state !== 'running';
	}

	/**
	 * A fresh gamepad button press, which audio/ polls for while the sound waits (#418). A pad sends no
	 * DOM event, so the gesture listeners never see it; try the same resume they would. A browser that
	 * doesn't count a pad press as a user activation leaves the context suspended, which does no harm,
	 * and the next press tries again.
	 */
	padPressed(): void {
		if (this.armed) this.unlock();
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

	/** Try again the recorded samples that failed to load and have tries left (#525). */
	retrySamples(): void {
		if (this.ac && !this.opts.offline) sampleBank(this.ac).retry();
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
			/** Recorded samples decoded so far (#474); cues without theirs play their code-built sound. */
			samples: this.ac ? sampleBank(this.ac).size : 0,
		};
	}

	dispose(): void {
		this.disarm();
		this.page?.removeEventListener('visibilitychange', this.onVisibility);
		if (this.sleepTimer !== null) clearTimeout(this.sleepTimer);
		this.sleepTimer = null;
		this.ac?.removeEventListener?.('statechange', this.onState);
		this.voices.clear();
		if (this.ac) stringBank(this.ac).dispose();
		if (this.ac && !this.opts.offline && 'close' in this.ac) void (this.ac as AudioContext).close();
		this.ac = null;
		this.mix = null;
	}

	private arm(): void {
		if (this.armed) return;
		this.armed = true;
		for (const type of UNLOCK_EVENTS) this.target?.addEventListener(type, this.unlock);
	}

	private disarm(): void {
		if (!this.armed) return;
		this.armed = false;
		for (const type of UNLOCK_EVENTS) this.target?.removeEventListener(type, this.unlock);
	}

	/** The context is running: stop listening for gestures and let the mix through. */
	private settle(): void {
		this.unlocked = true;
		this.disarm();
		if (this.isHidden()) this.sleep();
		else this.mix?.hush(false);
	}

	private isHidden(): boolean {
		if (this.opts.hidden) return this.opts.hidden();
		return typeof document !== 'undefined' && document.visibilityState === 'hidden';
	}

	/**
	 * The page hid: fade out, then suspend. The context clock stops with it,
	 * so the music and every sounding cue pick up where they were.
	 */
	private sleep(): void {
		const ac = this.ac;
		if (!ac || this.opts.offline || this.asleep || ac.state !== 'running' || !('suspend' in ac)) return;
		this.asleep = true;
		this.mix?.hush(true);
		this.sleepTimer = setTimeout(() => {
			this.sleepTimer = null;
			if (this.ac === ac && this.asleep) void (ac as AudioContext).suspend().catch(() => {});
		}, HIDE_FADE * 1000);
	}

	/** The page is showing again: resume what `sleep` or the browser stopped, if a gesture ever started it. */
	private wake(): void {
		const ac = this.ac;
		if (this.sleepTimer !== null) clearTimeout(this.sleepTimer);
		this.sleepTimer = null;
		const due = this.asleep || this.unlocked;
		this.asleep = false;
		if (!ac || !due || !('resume' in ac)) return;
		if (ac.state === 'running') {
			this.settle();
			return;
		}
		// Some browsers want a fresh gesture after an interruption.
		this.arm();
		void (ac as AudioContext).resume().then(this.onState, () => {});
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
		if (!this.opts.offline) this.ac.addEventListener?.('statechange', this.onState);
		this.mix = new Mixer(this.ac, this.volumes, { hall: this.opts.hall });
		this.mix.duck(this.ducked);
		this.noise = makeNoise(this.ac, this.opts.noise);
		// The recorded samples (#474); cues play their code-built sound until these decode.
		if (!this.opts.offline) void sampleBank(this.ac).load();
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
