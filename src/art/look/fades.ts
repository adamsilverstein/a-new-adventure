import type { AirLevel } from '@core/quality';

/** Seconds for something to come or go when the quality step changes (#668). */
const FADE = 1;
/** The longest frame a fade counts: the first one after a step is a long one, and would be a jump. */
const LONGEST = 0.1;

/** How much of each is on screen, 0 to 1. */
export interface Shown {
	/** Contact shade and sun shafts, by screen pass. */
	shade: number;
	/** Glow round flames and lamps. */
	bloom: number;
	/** Mist, and the sun shafts' cheap stand-in where there is no pass for them. */
	haze: number;
	/** The sun's shadows. What is missing of them is made up for by round ones. */
	shadow: number;
}

const wanted = (air: AirLevel, shadows: boolean): Shown => ({ shade: air === 'full' ? 1 : 0, bloom: air === 'full' || air === 'glow' ? 1 : 0, haze: air === 'off' ? 0 : 1, shadow: shadows ? 1 : 0 });

/** Eases what a quality step adds or takes away, so it never comes or goes in one frame in the middle of play. */
export class Fades {
	readonly shown: Shown = wanted('full', true);
	private to: Shown = wanted('full', true);
	private want: AirLevel = 'full';

	/** `atOnce`: nothing has been drawn yet, or a test wants to see the step itself. */
	set(air: AirLevel, shadows: boolean, atOnce: boolean): void {
		this.want = air;
		this.to = wanted(air, shadows);
		if (atOnce) Object.assign(this.shown, this.to);
	}

	step(dt: number): void {
		const by = Math.min(dt, LONGEST) / FADE;
		for (const k of Object.keys(this.shown) as (keyof Shown)[]) {
			const from = this.shown[k];
			this.shown[k] = from < this.to[k] ? Math.min(this.to[k], from + by) : Math.max(this.to[k], from - by);
		}
	}

	/** The level to draw now: the last one has no way to show mist, so the one above it stays until the mist has gone. */
	get level(): AirLevel {
		return this.want === 'off' && (this.shown.haze > 0 || this.shown.shadow > 0) ? 'plain' : this.want;
	}
}
