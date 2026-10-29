import type { Camera } from 'three';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { bubblePlacement } from './model';

/** Most bubbles on screen at once; the oldest goes first. */
const MAX_BUBBLES = 3;
/** Pixels a bubble keeps from the screen edge. */
const EDGE = 24;

interface Bubble {
	el: HTMLElement;
	/** World anchor, or null for a place line drawn as a caption. */
	position: Vec3 | null;
	speaker: string | null;
	left: number;
}

/**
 * Speech bubbles for `bark:show` on the `bark` channel (#73). A line with a
 * position floats over the speaker with a tail; a place line (null
 * position) is a caption above the toasts. Every line is on-screen text, so
 * speech is always subtitled.
 */
export class BarkLayer {
	readonly root = document.createElement('div');
	private readonly captions = document.createElement('div');
	private readonly bubbles: Bubble[] = [];
	private readonly projected = new Vector3();

	constructor() {
		this.root.className = 'hud-barks';
		this.captions.className = 'hud-captions';
		this.root.append(this.captions);
	}

	show(text: string, speaker: string | null, position: Vec3 | null, durationMs: number): void {
		// A speaker says one thing at a time; a new place line replaces the last.
		const same = this.bubbles.findIndex((b) => (position ? b.position !== null && b.speaker === speaker && speaker !== null : b.position === null));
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
		this.bubbles.push({ el, position: position ? { ...position } : null, speaker, left: durationMs / 1000 });
	}

	/** Count down on real time and keep world bubbles over their speaker. */
	update(realDt: number, camera: Camera, width: number, height: number): void {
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
			b.el.style.translate = `${at.x}px ${at.y}px`;
		}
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
