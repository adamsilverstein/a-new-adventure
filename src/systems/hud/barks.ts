import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { bubblePlacement } from './model';

/** Most bubbles on screen at once; the oldest goes first. */
const MAX_BUBBLES = 3;
/** Pixels a bubble keeps from the screen edge. */
const EDGE = 24;
/** Space between a bubble and its anchor, in em, matching hud.css; more when the key cap is there too. */
const GAP = 0.7;
const LIFTED_GAP = 2.6;

interface Bubble {
	el: HTMLElement;
	/** World anchor, or null for a caption. */
	position: Vec3 | null;
	speaker: string | null;
	left: number;
	/** Bubble height and font size in px, measured once (and again after a text-scale change). */
	size: { height: number; em: number } | null;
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
		this.bubbles.push({ el, position: position ? { ...position } : null, speaker, left: durationMs / 1000, size: null });
	}

	/**
	 * Count down on real time and keep world bubbles over their speaker.
	 * `top` is the pixel line bubbles stay below, clear of the top HUD. `lift`
	 * raises them over the interact key cap, which sits on the same speaker.
	 */
	update(realDt: number, camera: Camera, width: number, height: number, top: number, lift: boolean): void {
		this.root.dataset.lift = String(lift);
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
			// The bubble hangs above its anchor, so push the anchor down until the whole bubble clears `top`.
			b.size ??= { height: b.el.offsetHeight, em: parseFloat(getComputedStyle(b.el).fontSize) || 16 };
			const tail = b.size.height + (lift ? LIFTED_GAP : GAP) * b.size.em;
			b.el.style.translate = `${at.x}px ${Math.max(at.y, top + tail)}px`;
		}
	}

	/** Text scale changed: measure bubbles again on the next update. */
	remeasure(): void {
		for (const b of this.bubbles) b.size = null;
	}

	clear(): void {
		while (this.bubbles.length) this.drop(0);
	}

	/** Lines on screen, oldest first, for tests. */
	lines(): string[] {
		return this.bubbles.map((b) => (b.speaker ? `${b.speaker}: ` : '') + (b.el.querySelector('.hud-bark-text')?.textContent ?? ''));
	}

	private drop(i: number): void {
		const [b] = this.bubbles.splice(i, 1);
		b?.el.remove();
	}
}
