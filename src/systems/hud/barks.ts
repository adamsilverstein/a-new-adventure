import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { keepOnScreen } from '@core/screen';
import { besideKeepingMore, bubbleBeside, bubbleOverCap, bubblePlacement, bubbleSide, bubbleSideClearOfCap, bubbleSideY, clearAbove, clearBelow, type BubbleSide, type ScreenRect } from './model';

/** Most bubbles on screen at once; the oldest goes first. */
const MAX_BUBBLES = 3;
/** The last of a line's time, in which it fades (hud.css). */
const FADE_SECONDS = 0.4;
/** Pixels a bubble keeps from the screen edge. */
const EDGE = 24;
/** Space between a bubble and its anchor, in em, matching hud.css; it is also what a bubble keeps from the key cap. */
const GAP = 0.7;
/** Space a bubble keeps under a HUD box it would cross, in em. */
const CLEAR_GAP = 0.3;

type Beside = Exclude<BubbleSide, { side: 'above' }>;

interface Bubble {
	/** The line's `bark:show` id, for `hide()`. */
	id: string | null;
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
	/** Place lines are out of sight (hud/ hides its toast column under a card, or them under an item's toast on a short phone): their clocks wait meanwhile (#396, #533). */
	captionsHeld = false;

	constructor() {
		this.root.className = 'hud-barks';
		this.captions.className = 'hud-captions';
		this.root.append(this.captions);
	}

	show(text: string, speaker: string | null, at: Vec3 | null, durationMs: number, id: string | null = null): void {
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
		// Out of sight until update() has put it by its speaker: until then it sits in the overlay's top left corner.
		if (position) el.style.visibility = 'hidden';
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
		this.bubbles.push({ id, el, position: position ? { ...position } : null, speaker, left: durationMs / 1000, size: null, beside: {} });
	}

	/**
	 * Count down on real time and keep world bubbles by their speaker.
	 * `top` is the pixel line bubbles stay below, clear of the top HUD. `cap`
	 * gives the interact key cap's box, or null with no prompt up: a bubble
	 * goes over it, or beside its speaker and off it, wherever the cap is.
	 * A bubble stays under `top` and under the boxes `clear` gives (the HUD's
	 * top corners, the minimap while it shows); both are read only while a
	 * speaker has a bubble. It goes above its speaker, or beside them when
	 * held that low it would cover them (#339, #356), and always whole on screen.
	 * Beside its speaker it also keeps over the boxes `keepAbove` gives: a phone's on-screen buttons (#477).
	 * It keeps over the boxes `toasts` gives too (a find, the guardian's row on a short screen), but those give way first.
	 * With no room for that it may cross the boxes `clear` gives, but never those `keepOff` gives (the guardian's name and bar).
	 */
	update(realDt: number, camera: Camera, width: number, height: number, top: number, cap: () => ScreenRect | null = () => null, clear: () => ScreenRect[] = () => [], keepAbove: () => ScreenRect[] = () => [], keepOff: () => ScreenRect[] = () => [], toasts: () => ScreenRect[] = () => []): void {
		let boxes: ScreenRect[] | null = null;
		let buttons: ScreenRect[] | null = null;
		let notes: ScreenRect[] | null = null;
		let key: ScreenRect | null | undefined;
		for (let i = this.bubbles.length - 1; i >= 0; i--) {
			const b = this.bubbles[i]!;
			if (b.position || !this.captionsHeld) b.left -= realDt;
			if (b.left <= 0) {
				this.drop(i);
				continue;
			}
			b.el.dataset.ending = String(b.left < FADE_SECONDS);
			if (!b.position) continue;
			this.projected.set(b.position.x, b.position.y, b.position.z).project(camera);
			const at = bubblePlacement(this.projected, width, height, EDGE);
			b.el.hidden = !at.visible;
			b.size ??= this.measure(b);
			const screen = { width, height };
			const { em } = b.size;
			this.projected.set(b.position.x, 0, b.position.z).project(camera);
			const feet = bubblePlacement(this.projected, width, height, EDGE);
			const was = (b.el.dataset.side ?? 'above') as BubbleSide['side'];
			boxes ??= clear();
			if (key === undefined) key = cap();
			// Above, it is centred on its speaker and slid in from the sides; `under` is how high that span may go.
			const x = keepOnScreen({ x: at.x, y: 0 }, b.size, screen, EDGE).x;
			const under = clearBelow(x - b.size.width / 2, x + b.size.width / 2, boxes, top, CLEAR_GAP * em);
			// Over the key cap when that is where it would sit.
			const { gap, floor } = bubbleOverCap(at.y, x - b.size.width / 2, x + b.size.width / 2, b.size.height, key, under, GAP * em, em);
			const spot = bubbleSide(at, feet, b.size, gap, GAP * em, screen, under, EDGE, em, was, floor);
			if (spot.side !== 'above') {
				// Its side if it is whole on screen under the boxes there; failing that the other, if that keeps more of it on.
				const keep = (buttons ??= keepAbove());
				const otherSpot = bubbleBeside(spot.side === 'right' ? 'left' : 'right', at, feet, b.size.width, GAP * em, width, EDGE, em);
				const over = (above: ScreenRect[]) => {
					const mine = this.fitBeside(b, spot, at, feet, boxes!, top, height, key ?? null, above);
					return besideKeepingMore(mine, mine.off > 0 && otherSpot ? this.fitBeside(b, otherSpot, at, feet, boxes!, top, height, key ?? null, above) : null);
				};
				const low = (notes ??= toasts());
				let best = over([...keep, ...low]);
				if (best.off > 0 && low.length) best = over(keep);
				if (best.off > 0 && keep.length) {
					// Neither side has room under the hearts and the generation and over the buttons: a phone at 200% text (#477).
					// Then over the hearts' corner, which can wait, rather than off the screen's foot or over a button the player needs.
					const both = [spot, otherSpot].filter((s): s is Beside => !!s).map((s) => this.fitBeside(b, s, at, feet, keepOff(), top, height, key ?? null, keep));
					for (const fit of both) if (fit.off < best.off) best = fit;
				}
				// Nothing keeps it off the key cap and whole on screen, as with the camera still on its way to a low speaker (#690):
				// it covers the cap until there is room.
				this.placeBeside(b, best.off > 0 ? { ...best, y: best.onCap } : best);
				continue;
			}
			b.el.dataset.side = 'above';
			b.el.style.maxInlineSize = b.el.style.boxSizing = '';
			b.el.style.setProperty('--gap', `${gap}px`);
			// It hangs above its anchor, so push the anchor down until the whole bubble clears `under`.
			b.el.style.translate = `${x}px ${Math.max(at.y, under + b.size.height + gap)}px`;
			b.el.style.visibility = '';
		}
	}

	/**
	 * Where `b` would sit beside its speaker at `spot`, narrowed to the room
	 * there: the y of its middle, under every box it would cross and off the
	 * key cap `cap`. `off` is how many px of it that leaves past the screen's foot.
	 */
	private fitBeside(b: Bubble, spot: Beside, head: { y: number }, feet: { y: number }, boxes: ScreenRect[], top: number, height: number, cap: ScreenRect | null, above: ScreenRect[] = []): { spot: Beside; width: number; y: number; off: number; onCap: number } {
		let size = b.beside[spot.side];
		if (!size || Math.abs(size.width - spot.width) > 8) {
			const { maxInlineSize, boxSizing } = b.el.style;
			b.el.style.boxSizing = 'border-box';
			b.el.style.maxInlineSize = `${spot.width}px`;
			size = b.beside[spot.side] = { width: spot.width, height: b.el.offsetHeight };
			Object.assign(b.el.style, { maxInlineSize, boxSizing });
		}
		const [left, right] = spot.side === 'right' ? [spot.x, spot.x + spot.width] : [spot.x - spot.width, spot.x];
		const em = b.size?.em ?? 16;
		const low = clearBelow(left, right, boxes, top, CLEAR_GAP * em);
		// Its foot: the screen's, or higher over any on-screen button under its span.
		const foot = clearAbove(left, right, above, height - EDGE, CLEAR_GAP * em);
		return { spot, width: size.width, ...bubbleSideClearOfCap(bubbleSideY(head.y, feet.y, size.height, low, foot), left, right, size.height, cap, low, foot, CLEAR_GAP * em) };
	}

	private placeBeside(b: Bubble, at: { spot: Beside; width: number; y: number }): void {
		b.el.dataset.side = at.spot.side;
		b.el.style.boxSizing = 'border-box';
		b.el.style.maxInlineSize = `${at.width}px`;
		b.el.style.translate = `${at.spot.x}px ${at.y}px`;
		b.el.style.visibility = '';
	}

	/** Fade line `id` now, if it is still up. */
	hide(id: string): void {
		for (const b of this.bubbles) if (b.id === id) b.left = Math.min(b.left, FADE_SECONDS);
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

	/** Someone on screen has a bubble up. hud/ keeps the controls panel out of its way meanwhile (#395). */
	get speaking(): boolean {
		return this.bubbles.some((b) => b.position !== null && !b.el.hidden);
	}

	/** A place line is up and in sight. hud/ keeps the controls panel out of its way on the shortest screens (#532). */
	get captioning(): boolean {
		return !this.captions.hidden && this.bubbles.some((b) => b.position === null);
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
