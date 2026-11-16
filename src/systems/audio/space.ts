import { seededFor } from './strings';

/** Seconds the hall takes to fall 60 dB. */
export const HALL_SECONDS = 3.4;

/**
 * The impulse response of a big, dark stone hall (#262), built in code so
 * nothing is downloaded: a short pre-delay, a dozen early reflections off
 * near walls (different each side, for width), then a dense tail that fades
 * in and darkens as it decays, like stone and air soaking up the highs.
 * The low end is thinned so the bass stays clear.
 */
export function hallImpulse(ac: BaseAudioContext, seconds = HALL_SECONDS): AudioBuffer {
	const rate = ac.sampleRate;
	const len = Math.floor(rate * (seconds + 0.2));
	const ir = ac.createBuffer(2, len, rate);
	const decay = 6.91 / seconds;
	for (let ch = 0; ch < 2; ch++) {
		const random = seededFor(`hall-${ch}`);
		const data = ir.getChannelData(ch);
		const pre = 0.018;
		// Early reflections: sparse taps from 12 to 95 ms, quieter the later they come.
		for (let k = 0; k < 12; k++) {
			const at = pre + 0.012 + random() * 0.083;
			const i = Math.floor(at * rate);
			if (i < len) data[i] = (data[i] ?? 0) + (random() < 0.5 ? -1 : 1) * (0.9 - at * 5) * 0.8;
		}
		let lp = 0;
		let low = 0;
		for (let i = 0; i < len; i++) {
			const time = i / rate;
			if (time < pre + 0.02) continue;
			const tail = time - pre - 0.02;
			// Darker as it decays.
			const k = 0.12 + 0.55 * Math.exp(-tail * 2.2);
			lp += k * ((random() * 2 - 1) - lp);
			low += 0.004 * (lp - low);
			const fadeIn = Math.min(1, tail / 0.07);
			data[i] = (data[i] ?? 0) + (lp - low) * fadeIn * Math.exp(-tail * decay) * 1.6;
		}
	}
	return ir;
}
