import { sampleBank } from '../samples/bank';
import { SAMPLES, type SampleRecipe } from '../samples/sources';
import type { Synth } from '../synth';

/** The recorded instruments the music plays (#474, D49). */
export type SampledInst = 'guitar' | 'clarinet' | 'violin';

const PREFIX: Record<SampledInst, string> = { guitar: 'gtr-', clarinet: 'clar-', violin: 'vln-' };

/** Each instrument's notes: [sample id, the note it sounds]. */
const NOTES: Record<SampledInst, [string, number][]> = Object.fromEntries(
	(Object.keys(PREFIX) as SampledInst[]).map((inst) => [
		inst,
		(Object.entries(SAMPLES) as [string, SampleRecipe][]).filter(([id, r]) => id.startsWith(PREFIX[inst]) && r.note !== undefined).map(([id, r]) => [id, r.note!]),
	]),
) as Record<SampledInst, [string, number][]>;

/** How a held note is shaped, in semitones. */
export interface Expression {
	/** Slide up into the note from this far below. */
	scoop?: number;
	/** The klezmer sob (krekhts): fall this far at the note's end. */
	sob?: number;
	/** Vibrato depth, eased in after the attack. */
	vib?: number;
}

const SCOOP_TIME = 0.14;
const SOB_TIME = 0.18;
const VIB_RATE = 5.2;
const VIB_DELAY = 0.45;

/**
 * Play `midi` on a recorded instrument at context time `t`, as part of the
 * voice `s` (the music's, or a cue's, so the voice limit can cut it): the nearest loaded recording, pitched by playback rate, with its
 * expression as curves on that rate. A guitar note rings for `ring` seconds
 * past `dur` then fades; a clarinet or violin note swells and lets go at
 * `dur`. False when the instrument hasn't loaded.
 */
export function playSampled(s: Synth, inst: SampledInst, t: number, midi: number, dur: number, vel: number, expr: Expression = {}, ring = 1.2): boolean {
	const ac = s.ac;
	const bank = sampleBank(ac);
	let best: [string, number] | null = null;
	for (const n of NOTES[inst]) {
		if (!bank.get(n[0])) continue;
		if (!best || Math.abs(n[1] - midi) < Math.abs(best[1] - midi)) best = n;
	}
	if (!best) return false;
	const buf = bank.get(best[0])!;
	const rate = Math.pow(2, (midi - best[1]) / 12);
	const src = ac.createBufferSource();
	src.buffer = buf;
	const p = src.playbackRate;
	if (expr.scoop) {
		p.setValueAtTime(rate * Math.pow(2, -expr.scoop / 12), t);
		p.linearRampToValueAtTime(rate, t + SCOOP_TIME);
	} else p.setValueAtTime(rate, t);
	if (expr.sob && dur > SOB_TIME * 2) {
		p.setValueAtTime(rate, t + dur - SOB_TIME);
		p.exponentialRampToValueAtTime(rate * Math.pow(2, -expr.sob / 12), t + dur);
	}
	const blown = inst !== 'guitar';
	const length = buf.duration / rate;
	const end = Math.min(length, blown ? dur + 0.35 : dur + ring + 0.4);
	const g = ac.createGain();
	const env = g.gain;
	if (blown) {
		// A breath or a bow: in over 60 ms, a swell to the middle, a gentle let-go.
		env.setValueAtTime(0.0001, t);
		env.exponentialRampToValueAtTime(vel * 0.75, t + 0.06);
		env.linearRampToValueAtTime(vel, t + Math.max(0.1, dur * 0.45));
		env.linearRampToValueAtTime(vel * 0.8, t + Math.max(0.12, dur));
		env.setTargetAtTime(0.0001, t + Math.max(0.12, dur), 0.08);
	} else {
		env.setValueAtTime(vel, t);
		env.setTargetAtTime(0.0001, t + Math.min(length - 0.4, dur + ring), 0.12);
	}
	src.connect(g).connect(s.out);
	s.schedule(src, t, t + end);
	if (expr.vib) {
		const lfo = ac.createOscillator();
		lfo.frequency.value = VIB_RATE;
		const depth = ac.createGain();
		depth.gain.setValueAtTime(0, t);
		depth.gain.setValueAtTime(0, t + VIB_DELAY);
		depth.gain.linearRampToValueAtTime(rate * (Math.pow(2, expr.vib / 12) - 1), t + VIB_DELAY + 0.5);
		lfo.connect(depth).connect(p);
		s.schedule(lfo, t, t + end);
	}
	return true;
}

/** True once the music's instruments have all decoded on `ac`. The music asks for them (`Music.setState`). */
export function musicSamplesReady(ac: BaseAudioContext): boolean {
	return sampleBank(ac).musicReady;
}
