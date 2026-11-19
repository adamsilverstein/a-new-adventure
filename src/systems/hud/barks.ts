import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { keepOnScreen } from '@core/screen';
import { bubbleBeside, bubblePlacement, bubbleSide, bubbleSideY, clearAbove, clearBelow, type BubbleSide, type ScreenRect } from './model';

/** Most bubbles on screen at once; the oldest goes first. */
const MAX_BUBBLES = 3;
/** Pixels a bubble keeps from the screen edge. */
const EDGE = 24;
/** Space between a bubble and its anchor, in em, matching hud.css; more when the key cap is there too. */
const GAP = 0.7;
const LIFTED_GAP = 2.6;
/** Space a bubble keeps under a HUD box it would cross, in em. */
const CLEAR_GAP = 0.3;

type Beside = Exclude<BubbleSide, { side: 'above' }>;
/** What a bubble keeps clear of, in the overlay's px: `under` boxes it stays below, `over` boxes it stays above. */
export interface BubbleClear {
	under: ScreenRect[];
	over: ScreenRect[];
}

interface Bubble {
	el: HTMLElement;
	/** World anchor, or null for a caption. */
	position: Vec3 | null;
	speaker: string | null;
	left: number;
	/** Bubble size and font size in px at its full width, measured once (and again after a text-scale change). */
	size: { width: number; height: number; em: number } | null;
	/** Its size narrowed to sit beside the speaker on each side, measured again when the width it gets moves by more than a few px. */
	beside: Partial<Record<Beside['side'], { width: number; height: number }>>;
}

/**
 * Speech bubbles for `bark:show` on the `bark` channel (#73). A line with a
 * position floats over the speaker with a tail; a place line (null
 * position) is a caption above the toasts. Every line is on-screen text, so
 * speech is always subtitled.
 */
export class BarkLayer {
	readonly root = document.createElement('div');
	/** Place lines. hud/ moves this into its toast column, so a caption stacks above a note instead of over it. */
	readonly captions = document.createElement('div');
	private readonly bubbles: Bubble[] = [];
	private readonly projected = new Vector3();

	constructor() {
		this.root.className = 'hud-barks';
		this.captions.className = 'hud-captions';
		this.root.append(this.captions);
	}

	show(text: string, speaker: string | null, at: Vec3 | null, durationMs: number): void {
		// Only a speaker gets a bubble over them. story/'s place lines carry the room spawn as their position
		// but no speaker, so they are captions, not a nameless bubble at the heir's feet.
		const position = speaker !== null ? at : null;
		// A speaker says one thing at a time; a new caption replaces the last.
		const same = this.bubbles.findIndex((b) => (position ? b.position !== null && b.speaker === speaker : b.position === null));
		if (same >= 0) this.drop(same);
		while (this.bubbles.length >= MAX_BUBBLES) this.drop(0);

		const el = document.createElement('div');
		el.className = 'hud-bark';
		el.dataset.anchor = position ? 'world' : 'caption';
		if (speaker) {
			const who = document.createElement('span');
			who.className = 'hud-bark-speaker';
			who.textContent = speaker;
			el.append(who);
		}
		const line = document.createElement('p');
		line.className = 'hud-bark-text';
		line.textContent = text;
		el.append(line);
		(position ? this.root : this.captions).append(el);
		this.bubbles.push({ el, position: position ? { ...position } : null, speaker, left: durationMs / 1000, size: null, beside: {} });
	}

	/**
	 * Count down on real time and keep world bubbles by their speaker.
	 * `top` is the pixel line bubbles stay below, clear of the top HUD. `lift`
	 * raises them over the interact key cap, which sits on the same speaker.
	 * A bubble stays under `top` and under the `under` boxes `clear` gives (the
	 * HUD's top corners, the minimap while it shows), read only while a
	 * speaker has a bubble. It goes above its speaker, or beside them when held
	 * that low it would cover them (#339, #356), and always whole on screen.
	 * It also keeps above the `over` boxes (the first-run controls panel, #374)
	 * while some spot by its speaker has the room.
	 */
	update(realDt: number, camera: Camera, width: number, height: number, top: number, lift: boolean, clear: () => BubbleClear = () => ({ under: [], over: [] })): void {
		this.root.dataset.lift = String(lift);
		let boxes: BubbleClear | null = null;
		for (let i = this.bubbles.length - 1; i >= 0; i--) {
			const b = this.bubbles[i]!;
			b.left -= realDt;
			if (b.left <= 0) {
				this.drop(i);
				continue;
			}
			b.el.dataset.ending = String(b.left < 0.4);
			if (!b.position) continue;
			this.projected.set(b.position.x, b.position.y, b.position.z).project(camera);
			const at = bubblePlacement(this.projected, width, height, EDGE);
			b.el.hidden = !at.visible;
			b.size ??= this.measure(b);
			const screen = { width, height };
			const { em } = b.size;
			const gap = (lift ? LIFTED_GAP : GAP) * em;
			this.projected.set(b.position.x, 0, b.position.z).project(camera);
			const feet = bubblePlacement(this.projected, width, height, EDGE);
			// The key cap sits over the speaker's head, so only a bubble above lifts over it.
			const was = (b.el.dataset.side ?? 'above') as BubbleSide['side'];
			boxes ??= clear();
			// Above, it is centred on its speaker and slid in from the sides; `under` is how high that span may go.
			const x = keepOnScreen({ x: at.x, y: 0 }, b.size, screen, EDGE).x;
			const under = clearBelow(x - b.size.width / 2, x + b.size.width / 2, boxes.under, top, CLEAR_GAP * em);
			const spot = bubbleSide(at, feet, b.size, gap, GAP * em, screen, under, EDGE, em, was);
			const beside = (side: Beside['side']) => bubbleBeside(side, at, feet, b.size!.width, GAP * em, width, EDGE, em);
			const fit = (s: Beside | null) => s && this.fitBeside(b, s, at, feet, boxes!, top, height);
			if (spot.side !== 'above') {
				// The first of its side and the other that is clear of every box; failing that, whichever is whole on screen and least over one.
				const mine = fit(spot)!;
				const other = mine.over > 0 ? fit(beside(spot.side === 'right' ? 'left' : 'right')) : null;
				this.placeBeside(b, other && (other.over === 0 || other.over + em < mine.over) ? other : mine);
				continue;
			}
			// It hangs above its anchor, so push the anchor down until the whole bubble clears `under`.
			const y = Math.max(at.y, under + b.size.height + gap);
			// Pushed down onto a box it should keep above, it goes beside its speaker if a side there is clear. It comes back with an em to spare.
			if (y - gap + (was === 'above' ? 0 : em) > clearAbove(x - b.size.width / 2, x + b.size.width / 2, boxes.over, height, CLEAR_GAP * em)) {
				const clearSide = [fit(beside('right')), fit(beside('left'))].find((f) => f?.over === 0);
				if (clearSide) {
					this.placeBeside(b, clearSide);
					continue;
				}
			}
			b.el.dataset.side = 'above';
			b.el.style.maxInlineSize = b.el.style.boxSizing = '';
			b.el.style.translate = `${x}px ${y}px`;
		}
	}

	/**
	 * Where `b` would sit beside its speaker at `spot`, narrowed to the room
	 * there: the y of its middle, under every `under` box it would cross and
	 * above every `over` box. `over` is how many px it can't keep of that: past
	 * the top of an `over` box, or (counted far worse) off the screen's foot.
	 */
	private fitBeside(b: Bubble, spot: Beside, head: { y: number }, feet: { y: number }, boxes: BubbleClear, top: number, height: number): { spot: Beside; width: number; y: number; over: number } {
		let size = b.beside[spot.side];
		if (!size || Math.abs(size.width - spot.width) > 8) {
			const { maxInlineSize, boxSizing } = b.el.style;
			b.el.style.boxSizing = 'border-box';
			b.el.style.maxInlineSize = `${spot.width}px`;
			size = b.beside[spot.side] = { width: spot.width, height: b.el.offsetHeight };
			Object.assign(b.el.style, { maxInlineSize, boxSizing });
		}
		const [left, right] = spot.side === 'right' ? [spot.x, spot.x + spot.width] : [spot.x - spot.width, spot.x];
		const clearGap = CLEAR_GAP * (b.size?.em ?? 16);
		const low = clearBelow(left, right, boxes.under, top, clearGap);
		const foot = clearAbove(left, right, boxes.over, height - EDGE, clearGap);
		const offScreen = Math.max(0, low + size.height - (height - EDGE));
		return { spot, width: size.width, y: bubbleSideY(head.y, feet.y, size.height, low, foot), over: Math.max(0, low + size.height - foot) + offScreen * 1000 };
	}

	private placeBeside(b: Bubble, at: { spot: Beside; width: number; y: number }): void {
		b.el.dataset.side = at.spot.side;
		b.el.style.boxSizing = 'border-box';
		b.el.style.maxInlineSize = `${at.width}px`;
		b.el.style.translate = `${at.spot.x}px ${at.y}px`;
	}

	/** Text scale changed: measure bubbles again on the next update. */
	remeasure(): void {
		for (const b of this.bubbles) {
			b.size = null;
			b.beside = {};
		}
	}

	clear(): void {
		while (this.bubbles.length) this.drop(0);
	}

	/** Lines on screen, oldest first, for tests. */
	lines(): string[] {
		return this.bubbles.map((b) => (b.speaker ? `${b.speaker}: ` : '') + (b.el.querySelector('.hud-bark-text')?.textContent ?? ''));
	}

	/** The bubble's size at its full width. */
	private measure(b: Bubble): { width: number; height: number; em: number } {
		const { maxInlineSize, boxSizing } = b.el.style;
		b.el.style.maxInlineSize = b.el.style.boxSizing = '';
		const size = { width: b.el.offsetWidth, height: b.el.offsetHeight, em: parseFloat(getComputedStyle(b.el).fontSize) || 16 };
		Object.assign(b.el.style, { maxInlineSize, boxSizing });
		return size;
	}

	private drop(i: number): void {
		const [b] = this.bubbles.splice(i, 1);
		b?.el.remove();
	}
}
