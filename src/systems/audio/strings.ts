/**
 * A plucked guitar string, modelled in code (#262): Karplus-Strong with a
 * fractional-delay tuning allpass, a finger or pick excitation shaped by
 * where the string is plucked, a second, slightly detuned polarisation that
 * dies faster, an optional octave course (a 12-string's shimmer), open
 * strings that ring in sympathy when their harmonics line up, and the
 * body's air and top-plate resonances. Rendered to a buffer per note and
 * cached, so playing a note is one buffer source.
 */

/** How a string is played. Every field is a plain number, so voices are easy to tune by ear. */
export interface StringVoice {
	/** Seconds for a note at 110 Hz to fall 60 dB. Higher notes ring for less, as on a real guitar. */
	sustain: number;
	/**
	 * Loss filter weight at 110 Hz, 0 (bright, steel) to 0.5 (dark, nylon or
	 * a palm mute). Scaled down for higher notes so the highs die at the same
	 * rate in seconds, not per trip along the string.
	 */
	damping: number;
	/** Where the string is plucked, as a share of its length from the bridge (0.08 bright and nasal, 0.25 round). */
	pick: number;
	/** Excitation brightness, 0 (the flesh of a thumb) to 1 (a hard pick). Velocity scales it. */
	attack: number;
	/** Cents the second polarisation sits off the first, for the slow beat of a real string. */
	detune: number;
	/** Level of an octave course an octave up (a 12-string's shimmer), 0 for none. */
	octave: number;
	/** How much of the body's resonances to add. */
	body: number;
	/** Coupling into the open strings, so they ring in sympathy. 0 for none. */
	sympathetic: number;
	/** Longest the buffer may run, tail included. */
	maxSeconds: number;
}

/** A classical guitar played with the fingers: warm, round, long but soft. The lead. */
export const NYLON: StringVoice = { sustain: 5.5, damping: 0.42, pick: 0.2, attack: 0.5, detune: 1.2, octave: 0, body: 0.9, sympathetic: 0.006, maxSeconds: 4.5 };
/** A steel string fingerpicked near the bridge, with an octave course: the forest's shimmer. */
export const TWELVE: StringVoice = { sustain: 6.5, damping: 0.22, pick: 0.13, attack: 0.55, detune: 2, octave: 0.32, body: 0.6, sympathetic: 0.008, maxSeconds: 5 };
/** A steel string with a long ring, for volume swells under the band. */
export const SWELL: StringVoice = { sustain: 8, damping: 0.3, pick: 0.22, attack: 0.3, detune: 2.5, octave: 0.15, body: 0.5, sympathetic: 0.01, maxSeconds: 5.5 };
/** A palm-muted low string: the fight's bass. */
export const MUTED: StringVoice = { sustain: 0.45, damping: 0.5, pick: 0.18, attack: 0.5, detune: 0.8, octave: 0, body: 1.1, sympathetic: 0, maxSeconds: 0.8 };

/** Standard tuning's open strings, for sympathetic ring. */
const OPEN = [82.41, 110, 146.83, 196, 246.94, 329.63];

/**
 * One string's loop: a delay line, a two-tap loss filter and a first-order
 * allpass that tunes the fractional part of the period.
 */
class StringLoop {
	private readonly line: Float32Array;
	private i = 0;
	private prev = 0;
	private apIn = 0;
	private apOut = 0;
	private readonly c: number;
	private readonly rho: number;

	constructor(
		rate: number,
		hz: number,
		t60: number,
		private readonly s: number,
	) {
		const period = rate / hz;
		// The loss filter delays by `s` samples; the allpass makes up the rest of the fraction.
		const len = Math.max(2, Math.floor(period - s - 0.618));
		const frac = period - s - len;
		this.c = (1 - frac) / (1 + frac);
		this.line = new Float32Array(len);
		this.rho = Math.pow(10, -3 / (Math.max(0.05, t60) * hz));
	}

	get length(): number {
		return this.line.length;
	}

	/** Fill the line with an excitation (the string's shape the moment it's let go). */
	excite(e: Float32Array, gain: number): void {
		for (let k = 0; k < this.line.length; k++) this.line[k] = (e[k % e.length] ?? 0) * gain;
		// Prime the filters as if the string had been in this shape a moment already, so the first trip doesn't drop a sample.
		const last = this.line[this.line.length - 1]!;
		this.prev = last;
		this.apIn = this.rho * last;
		this.apOut = this.rho * last;
	}

	tick(input: number): number {
		const x = this.line[this.i]!;
		const lp = this.rho * ((1 - this.s) * x + this.s * this.prev);
		this.prev = x;
		const ap = this.c * lp + this.apIn - this.c * this.apOut;
		this.apIn = lp;
		this.apOut = ap;
		this.line[this.i] = ap + input;
		this.i = this.i + 1 === this.line.length ? 0 : this.i + 1;
		return x;
	}
}

/** A two-pole resonator (RBJ band-pass, 0 dB peak), for the body's modes. */
class Resonator {
	private x1 = 0;
	private x2 = 0;
	private y1 = 0;
	private y2 = 0;
	private readonly b0: number;
	private readonly a1: number;
	private readonly a2: number;

	constructor(rate: number, hz: number, q: number) {
		const w = (2 * Math.PI * hz) / rate;
		const alpha = Math.sin(w) / (2 * q);
		const a0 = 1 + alpha;
		this.b0 = alpha / a0;
		this.a1 = (-2 * Math.cos(w)) / a0;
		this.a2 = (1 - alpha) / a0;
	}

	tick(x: number): number {
		const y = this.b0 * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2;
		this.x2 = this.x1;
		this.x1 = x;
		this.y2 = this.y1;
		this.y1 = y;
		return y;
	}
}

/** A guitar body: the air mode, the top plate and a higher plate mode, [Hz, Q, gain]. */
const BODY: [number, number, number][] = [
	[98, 14, 0.55],
	[204, 9, 0.45],
	[395, 6, 0.35],
	[1250, 3, 0.2],
];

/**
 * The loss filter weight for this note. A trip along a high string is
 * short, so the same weight would strip its overtones many times faster
 * than a low string's; this keeps the loss per second about level, with a
 * little extra on high notes, as on a real string.
 */
export function noteDamping(v: StringVoice, hz: number): number {
	const p = Math.min(0.25, v.damping * (1 - v.damping) * Math.pow(110 / hz, 0.8));
	return (1 - Math.sqrt(1 - 4 * p)) / 2;
}

/** Seconds for this note to fall 60 dB: low strings ring longer than high ones. */
export function noteSustain(v: StringVoice, hz: number): number {
	return v.sustain * Math.pow(110 / hz, 0.55);
}

/**
 * The string's shape when it's released: a triangle peaking at the pick
 * point with a little noise, smoothed by the finger (softer for a thumb,
 * a quiet touch or nylon), DC removed.
 */
function excitation(len: number, rate: number, v: StringVoice, vel: number, random: () => number): Float32Array {
	const e = new Float32Array(len);
	const apex = Math.max(1, Math.round(v.pick * len));
	for (let k = 0; k < len; k++) {
		const tri = k < apex ? k / apex : (len - k) / (len - apex);
		e[k] = tri + (random() * 2 - 1) * 0.35;
	}
	// One-pole smoothing, run twice so it's the same forwards and back (no lean):
	// about 1 kHz for a soft thumb, 6 kHz for a hard pick.
	const bright = Math.min(1, v.attack * (0.45 + 0.55 * vel));
	const k1 = 1 - Math.exp((-2 * Math.PI * (900 + 5200 * bright)) / rate);
	for (let pass = 0; pass < 2; pass++) {
		let y = e[pass ? len - 1 : 0]!;
		for (let j = 0; j < len; j++) {
			const at = pass ? len - 1 - j : j;
			y += k1 * (e[at]! - y);
			e[at] = y;
		}
	}
	let mean = 0;
	for (let k = 0; k < len; k++) mean += e[k]!;
	mean /= len;
	let peak = 0;
	for (let k = 0; k < len; k++) {
		e[k] = e[k]! - mean;
		peak = Math.max(peak, Math.abs(e[k]!));
	}
	if (peak > 0) for (let k = 0; k < len; k++) e[k] = e[k]! / peak;
	return e;
}

/** Open strings whose harmonics meet the note's within 1%, so they'd ring along with it. */
export function sympatheticStrings(hz: number): number[] {
	return OPEN.filter((o) => {
		if (Math.abs(o / hz - 1) < 0.01) return false;
		for (let k = 1; k <= 5; k++) for (let m = 1; m <= 5; m++) if (Math.abs((k * o) / (m * hz) - 1) < 0.01) return true;
		return false;
	});
}

/**
 * Render one plucked note at full velocity scaled by `vel` (0-1), as mono
 * samples peaking near 1. `random` seeds the excitation's noise, so each
 * seed is a slightly different pluck.
 */
export function renderString(hz: number, v: StringVoice, rate: number, vel = 1, random: () => number = Math.random): Float32Array {
	const t60 = noteSustain(v, hz);
	const seconds = Math.min(v.maxSeconds, t60 + 0.15);
	const frames = Math.ceil(seconds * rate);
	const out = new Float32Array(frames);

	const main = new StringLoop(rate, hz, t60, noteDamping(v, hz));
	const shape = excitation(main.length, rate, v, vel, random);
	main.excite(shape, 1);
	const detuned = hz * Math.pow(2, v.detune / 1200);
	const second = new StringLoop(rate, detuned, t60 * 0.6, noteDamping(v, detuned));
	second.excite(shape, 0.6);
	const octave = hz * 2 * Math.pow(2, 2.5 / 1200);
	const course = v.octave > 0 && octave < rate / 6 ? new StringLoop(rate, octave, t60 * 0.7, noteDamping(v, octave) * 0.8) : null;
	course?.excite(excitation(course.length, rate, { ...v, attack: Math.min(1, v.attack * 1.4) }, vel, random), 1);
	const sym = v.sympathetic > 0 ? sympatheticStrings(hz).map((o) => new StringLoop(rate, o, noteSustain(v, o) * 1.2, noteDamping(v, o))) : [];
	const body = BODY.map(([f, q]) => new Resonator(rate, f, q));

	// A short knock of the finger on the string and top, through the body, gives the attack its thump.
	const knockLen = Math.round(rate * 0.004);
	// Under a millisecond of onset, so the first sample isn't a digital step.
	const onset = Math.max(1, Math.round(rate * 0.0007));
	const fadeFrom = frames - Math.round(rate * 0.06);
	let peak = 0;
	for (let n = 0; n < frames; n++) {
		let s = main.tick(0) + 0.45 * second.tick(0);
		if (course) s += v.octave * course.tick(0);
		const drive = s * v.sympathetic;
		let ring = 0;
		for (const loop of sym) ring += loop.tick(drive);
		const knock = n < knockLen ? (random() * 2 - 1) * (1 - n / knockLen) * 0.6 * vel : 0;
		const into = s + ring + knock;
		let b = 0;
		for (let r = 0; r < body.length; r++) b += body[r]!.tick(into) * BODY[r]![2];
		let y = s + ring + v.body * b * 1.8;
		if (n < onset) y *= n / onset;
		if (n >= fadeFrom) y *= (frames - n) / (frames - fadeFrom);
		out[n] = y;
		peak = Math.max(peak, Math.abs(y));
	}
	if (peak > 0) for (let n = 0; n < frames; n++) out[n] = out[n]! / peak;
	return out;
}

/** A seeded noise source per note, so a note sounds the same every time it's rendered, here or in the worker. */
export function seededFor(key: string): () => number {
	let s = 2166136261;
	for (let i = 0; i < key.length; i++) s = Math.imul(s ^ key.charCodeAt(i), 16777619);
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
