import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { keepOnScreen } from '@core/screen';
import { besideKeepingMore, bubbleBeside, bubbleOverCap, bubblePlacement, bubbleSide, bubbleSideClearOfCap, bubbleSideY, clearAbove, clearBelow, crosses, headSpot, type BubbleSide, type ScreenRect } from './model';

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

/** The part of a body, from the top, that a bubble may touch before it counts as covered. */
const HAIR = 0.2;
/** The narrowest a bubble may be to stand between the top corners, in em, as for the letter. */
const HEAD_MIN_EM = 14;

type Beside = Exclude<BubbleSide, { side: 'above' }>;

interface Bubble {
	/** The line's `bark:show` id, for `hide()`. */
	id: string | null;
	el: HTMLElement;
	/** World anchor, or null for a caption. */
	position: Vec3 | null;
	speaker: string | null;
	/** How high over the ground a speaker's bubble hangs, kept while the line is a caption. */
	height: number | null;
	left: number;
	/** Bubble size and font size in px at its full width, measured once (and again after a text-scale change). */
	size: { width: number; height: number; em: number } | null;
	/** Its size narrowed to sit beside the speaker on each side, measured again when the width it gets moves by more than a few px. */
	beside: Partial<Record<Beside['side'], { width: number; height: number }>>;
	/** It may not cover the heir or its speaker; `atHead` once it has gone to the head of the screen for that, where it stays. */
	bothInSight: boolean;
	atHead: boolean;
	head?: { width: number; height: number };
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
	private fight = false;

	constructor() {
		this.root.className = 'hud-barks';
		this.captions.className = 'hud-captions';
		this.root.append(this.captions);
	}

	/**
	 * While a guardian fights, a speaker's line is a caption too, in the one place hud/ keeps clear of the fight (#711):
	 * a bubble over the guardian went where it went, over the heir and the next blow. One already up moves there.
	 */
	get inFight(): boolean {
		return this.fight;
	}

	set inFight(on: boolean) {
		if (on === this.fight) return;
		this.fight = on;
		if (!on) return;
		const said = this.bubbles.filter((b) => b.position);
		const last = said.pop();
		if (!last) return;
		for (let i = this.bubbles.length - 1; i >= 0; i--) if (this.bubbles[i] !== last) this.drop(i);
		last.position = null;
		last.el.removeAttribute('style');
		delete last.el.dataset.side;
		last.el.dataset.anchor = 'caption';
		last.el.hidden = false;
		this.captions.append(last.el);
	}

	/**
	 * The guardian has yielded at `at`: its words belong over it again. story/ may have shown its plea already, on the
	 * same event, so a line that went to the captions comes back as a bubble.
	 */
	yielded(at: Vec3): void {
		this.fight = false;
		const b = this.bubbles.find((o) => o.position === null && o.speaker !== null);
		if (!b) return;
		b.position = { ...at, y: b.height ?? at.y };
		b.el.dataset.anchor = 'world';
		b.el.style.visibility = 'hidden';
		this.root.append(b.el);
	}

	show(text: string, speaker: string | null, at: Vec3 | null, durationMs: number, id: string | null = null, bothInSight = false): void {
		// Only a speaker gets a bubble over them. story/'s place lines carry the room spawn as their position
		// but no speaker, so they are captions, not a nameless bubble at the heir's feet.
		const position = speaker !== null && !this.fight ? at : null;
		// A speaker says one thing at a time; a new caption replaces the last.
		const same = this.bubbles.findIndex((b) => (position ? b.speaker === speaker : b.position === null));
		if (same >= 0) this.drop(same);
		while (this.bubbles.length >= MAX_BUBBLES) this.drop(0);

		const el = document.createElement('div');
		el.className = 'hud-bark';
		el.dataset.anchor = position ? 'world' : 'caption';
		// Out of sight until update() has put it by its speaker: until then it sits in the overlay's top left corner.
		if (position) el.style.visibility = 'hidden';
		if (speaker) {
			el.dataset.said = 'true';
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
		this.bubbles.push({ id, el, position: position ? { ...position } : null, speaker, height: at?.y ?? null, left: durationMs / 1000, size: null, beside: {}, bothInSight, atHead: false });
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
	 * Of those only the guardian's `choices` stay clear: rather than cross one, it goes over the boxes `clear` gives.
	 * A line shown with `bothInSight` goes to the head of the screen instead of over the boxes `bodyAt` gives, for its speaker and (null) the heir.
	 * There it stands clear of `corners`: the coins too, which on a phone stand outside the box of the top left corner.
	 * With no room for that it may cross the boxes `clear` gives, but never those `keepOff` gives (the guardian's name and bar).
	 */
	update(realDt: number, camera: Camera, width: number, height: number, top: number, cap: () => ScreenRect | null = () => null, clear: () => ScreenRect[] = () => [], keepAbove: () => ScreenRect[] = () => [], keepOff: () => ScreenRect[] = () => [], toasts: () => ScreenRect[] = () => [], bodyAt: (at: Vec3 | null) => ScreenRect | null = () => null, corners: () => ScreenRect[] = clear, choices: () => ScreenRect[] = () => []): void {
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
			const was = (b.atHead ? 'above' : (b.el.dataset.side ?? 'above')) as BubbleSide['side'];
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
				/** The better side with the boxes `clear` gives crossed, those `keepOff` gives not, and its foot over `above`. */
				const crossing = (above: ScreenRect[]) => {
					for (const s of [spot, otherSpot]) {
						const fit = s ? this.fitBeside(b, s, at, feet, keepOff(), top, height, key ?? null, above) : null;
						if (fit && fit.off < best.off) best = fit;
					}
				};
				if (best.off > 0 && low.length) {
					// The guardian's name and bar give way, but not what it asks: over the hearts' corner first (#798).
					const asked = choices();
					if (asked.length) {
						best = over([...keep, ...asked]);
						if (best.off > 0) crossing([...keep, ...asked]);
					}
					if (best.off > 0) best = over(keep);
				}
				if (best.off > 0 && keep.length) {
					// Neither side has room under the hearts and the generation and over the buttons: a phone at 200% text (#477).
					// Then over the hearts' corner, which can wait, rather than off the screen's foot or over a button the player needs.
					crossing(keep);
				}
				// No room over or under the key cap, as with the camera still on its way to a low speaker (#690):
				// as far under it as the screen goes, and the cap crosses it until there is room.
				if (best.off > 0) best = { ...best, y: best.onCap };
				this.placeBeside(b, best);
				const { x: tail, side } = best.spot;
				const h = b.beside[side]!.height;
				this.keepInSight(b, { left: side === 'right' ? tail : tail - best.width, right: side === 'right' ? tail + best.width : tail, top: best.y - h / 2, bottom: best.y + h / 2 }, bodyAt, corners, width);
				continue;
			}
			b.el.dataset.side = 'above';
			b.el.style.maxInlineSize = b.el.style.boxSizing = '';
			b.el.style.setProperty('--gap', `${gap}px`);
			// It hangs above its anchor, so push the anchor down until the whole bubble clears `under`.
			const tail = Math.max(at.y, under + b.size.height + gap);
			b.el.style.translate = `${x}px ${tail}px`;
			b.el.style.visibility = '';
			this.keepInSight(b, { left: x - b.size.width / 2, right: x + b.size.width / 2, top: tail - gap - b.size.height, bottom: tail - gap }, bodyAt, corners, width);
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

	/** Move `b`, placed at `box`, to the head of the screen if it covers the heir or its speaker there and not at the head. */
	private keepInSight(b: Bubble, box: ScreenRect, bodyAt: (at: Vec3 | null) => ScreenRect | null, corners: () => ScreenRect[], width: number): void {
		if (!b.bothInSight || !b.size) return;
		const bodies = [bodyAt(b.position), bodyAt(null)].filter((r): r is ScreenRect => !!r);
		const covers = (r: ScreenRect) => bodies.some((body) => crosses(r, body));
		// A box that only brushes the hair is where a bubble belongs.
		const brushes = !bodies.some((body) => crosses(box, { ...body, top: body.top + (body.bottom - body.top) * HAIR }));
		if (!b.atHead && brushes) return;
		const spot = headSpot(b.size, corners(), width, EDGE / 2, b.size.em, HEAD_MIN_EM * b.size.em, bodies);
		const height = spot.width < b.size.width ? this.heightAt(b, spot.width) : b.size.height;
		if (!b.atHead && covers({ left: spot.x - spot.width / 2, right: spot.x + spot.width / 2, top: spot.y, bottom: spot.y + height })) return;
		b.atHead = true;
		b.el.dataset.side = 'head';
		b.el.style.boxSizing = 'border-box';
		b.el.style.maxInlineSize = `${spot.width}px`;
		b.el.style.translate = `${spot.x}px ${spot.y}px`;
	}

	/** How tall `b` is at this width, measured again when that moves by more than a few px. */
	private heightAt(b: Bubble, width: number): number {
		if (!b.head || Math.abs(b.head.width - width) > 8) {
			const { maxInlineSize, boxSizing } = b.el.style;
			b.el.style.boxSizing = 'border-box';
			b.el.style.maxInlineSize = `${width}px`;
			b.head = { width, height: b.el.offsetHeight };
			Object.assign(b.el.style, { maxInlineSize, boxSizing });
		}
		return b.head.height;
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
			b.head = undefined;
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
		// offsetHeight is rounded, by up to half a pixel down: at the top of the screen that much of it was off (#741).
		const size = { width: b.el.offsetWidth, height: b.el.offsetHeight + 0.5, em: parseFloat(getComputedStyle(b.el).fontSize) || 16 };
		Object.assign(b.el.style, { maxInlineSize, boxSizing });
		return size;
	}

	private drop(i: number): void {
		const [b] = this.bubbles.splice(i, 1);
		b?.el.remove();
	}
}
