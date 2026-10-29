import { midiToHz, type VoiceId } from './score';

/**
 * The music's instruments, built from oscillators and the shared noise:
 * warm and soft-edged on purpose (sine and triangle bodies, low-passed pads),
 * so the music sits under the effects rather than competing with them.
 */
export interface Note {
	t: number;
	/** Seconds. */
	dur: number;
	notes: number[];
	vel: number;
}

type Play = (ac: BaseAudioContext, out: AudioNode, noise: AudioBuffer, n: Note) => void;

/** Attack to `peak` at `t`, then an exponential fall to silence at `end`. */
function env(ac: BaseAudioContext, t: number, attack: number, peak: number, end: number): GainNode {
	const g = ac.createGain();
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
	g.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + attack + 0.01, end));
	return g;
}

function osc(ac: BaseAudioContext, type: OscillatorType, hz: number, t: number, stop: number, detune = 0): OscillatorNode {
	const o = ac.createOscillator();
	o.type = type;
	o.frequency.value = hz;
	o.detune.value = detune;
	o.start(t);
	o.stop(stop);
	return o;
}

/** A struck tine: a sine with a quiet octave and a short inharmonic glint, ringing out over two seconds. */
const musicBox: Play = (ac, out, _noise, { t, notes, vel }) => {
	const hz = midiToHz(notes[0]!);
	for (const [ratio, amp, ring] of [
		[1, 1, 2.2],
		[2, 0.16, 0.9],
		[5.4, 0.06, 0.18],
	] as const) {
		osc(ac, 'sine', hz * ratio, t, t + ring + 0.05).connect(env(ac, t, 0.003, 0.16 * vel * amp, t + ring)).connect(out);
	}
};

/** Two gently detuned saws per note through a low-pass: a soft, breathing bed. */
const pad: Play = (ac, out, _noise, { t, dur, notes, vel }) => {
	const filter = ac.createBiquadFilter();
	filter.type = 'lowpass';
	filter.frequency.value = 750;
	filter.Q.value = 0.4;
	const end = t + dur + 1.2;
	const g = ac.createGain();
	const peak = 0.022 * vel;
	g.gain.setValueAtTime(0.0001, t);
	g.gain.linearRampToValueAtTime(peak, t + Math.min(0.9, dur * 0.5));
	g.gain.setValueAtTime(peak, t + dur);
	g.gain.exponentialRampToValueAtTime(0.0001, end);
	filter.connect(g).connect(out);
	for (const midi of notes) for (const cents of [-6, 6]) osc(ac, 'sawtooth', midiToHz(midi), t, end + 0.05, cents).connect(filter);
};

/** A round, plucked low note. */
const bass: Play = (ac, out, _noise, { t, dur, notes, vel }) => {
	const hz = midiToHz(notes[0]!);
	const end = t + dur * 1.1;
	const g = env(ac, t, 0.012, 0.11 * vel, end);
	g.connect(out);
	osc(ac, 'sine', hz, t, end + 0.05).connect(g);
	const body = ac.createGain();
	body.gain.value = 0.3;
	osc(ac, 'triangle', hz * 2, t, end + 0.05).connect(body).connect(g);
};

/** Triangle string with a quick decay; the low-pass takes off the edge. */
function plucked(ring: number, level: number): Play {
	return (ac, out, _noise, { t, notes, vel }) => {
		const hz = midiToHz(notes[0]!);
		const filter = ac.createBiquadFilter();
		filter.type = 'lowpass';
		filter.frequency.value = Math.min(4000, hz * 5);
		const g = env(ac, t, 0.004, level * vel, t + ring);
		filter.connect(g).connect(out);
		osc(ac, 'triangle', hz, t, t + ring + 0.05).connect(filter);
		const octave = ac.createGain();
		octave.gain.value = 0.25;
		osc(ac, 'sine', hz * 2, t, t + ring + 0.05).connect(octave).connect(filter);
	};
}

/** A breathy sine with slow vibrato that swells in and fades. */
const flute: Play = (ac, out, noise, { t, dur, notes, vel }) => {
	const hz = midiToHz(notes[0]!);
	const end = t + dur;
	const g = ac.createGain();
	const peak = 0.07 * vel;
	g.gain.setValueAtTime(0.0001, t);
	g.gain.linearRampToValueAtTime(peak, t + 0.6);
	g.gain.setValueAtTime(peak, end - 1);
	g.gain.exponentialRampToValueAtTime(0.0001, end);
	g.connect(out);
	const tone = osc(ac, 'sine', hz, t, end + 0.05);
	const lfo = osc(ac, 'sine', 4.8, t, end + 0.05);
	const depth = ac.createGain();
	depth.gain.value = hz * 0.004;
	lfo.connect(depth).connect(tone.frequency);
	tone.connect(g);
	// A little breath, band-passed around the note.
	const air = ac.createBufferSource();
	air.buffer = noise;
	air.loop = true;
	const band = ac.createBiquadFilter();
	band.type = 'bandpass';
	band.frequency.value = hz * 2;
	band.Q.value = 2;
	const airGain = ac.createGain();
	airGain.gain.value = 0.15;
	air.connect(band).connect(airGain).connect(g);
	air.start(t);
	air.stop(end + 0.05);
};

/** A soft frame drum: a falling sine thump with a little skin. */
const drum: Play = (ac, out, noise, { t, vel }) => {
	const o = osc(ac, 'sine', 120, t, t + 0.45);
	o.frequency.setValueAtTime(120, t);
	o.frequency.exponentialRampToValueAtTime(52, t + 0.25);
	o.connect(env(ac, t, 0.004, 0.22 * vel, t + 0.4)).connect(out);
	const skin = ac.createBufferSource();
	skin.buffer = noise;
	const band = ac.createBiquadFilter();
	band.type = 'bandpass';
	band.frequency.value = 350;
	band.Q.value = 1.2;
	skin.connect(band).connect(env(ac, t, 0.002, 0.12 * vel, t + 0.09)).connect(out);
	skin.start(t);
	skin.stop(t + 0.12);
};

/** A brushed shaker: high-passed noise, very short. */
const shaker: Play = (ac, out, noise, { t, vel }) => {
	const src = ac.createBufferSource();
	src.buffer = noise;
	const hp = ac.createBiquadFilter();
	hp.type = 'highpass';
	hp.frequency.value = 6000;
	src.connect(hp).connect(env(ac, t, 0.01, 0.05 * vel, t + 0.07)).connect(out);
	src.start(t, 0.1);
	src.stop(t + 0.1);
};

export const INSTRUMENTS: Record<VoiceId, Play> = {
	pad,
	bass,
	musicBox,
	pluck: plucked(0.9, 0.09),
	harp: plucked(1.6, 0.09),
	flute,
	drum,
	shaker,
};

/** A small stereo room, so the music sounds like it is played somewhere. Seeded, so renders repeat. */
export function roomImpulse(ac: BaseAudioContext, seconds = 2.2, seed = 7): AudioBuffer {
	const len = Math.floor(ac.sampleRate * seconds);
	const buf = ac.createBuffer(2, len, ac.sampleRate);
	let s = seed;
	const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 0x100000000) * 2 - 1;
	for (let ch = 0; ch < 2; ch++) {
		const data = buf.getChannelData(ch);
		for (let i = 0; i < len; i++) data[i] = rand() * (1 - i / len) ** 3;
	}
	return buf;
}
