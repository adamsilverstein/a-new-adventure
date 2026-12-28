import { OPEN, type Clear } from './duel';

/** A box on the screen, in pixels from the top left of the overlay. */
export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** What stands along the top or the bottom for a whole fight. Not the lines spoken in it: the picture would shift for each. */
const BANDS = '.hud-guardian, .hud-teach';
/** The thumbs' places. `.touch-rest` goes while the stick is held, and its place is kept. */
const LEFT = '.touch-rest';
const RIGHT = '.touch-button';
const MENU = '.touch-menu-button';

/** The free part never shrinks past these, whatever text size makes of the HUD: the camera has to have somewhere to put the heir. */
const LEAST = { top: 0.4, bottom: 0.3, left: 0.4, right: 0.4 };
/** The same under a kneeling guardian's choice, which stands higher than its bar did. */
const LEAST_KNEELING = 0;

/** Kept between the heir and a box, as a share of the half-screen, so their feet don't stand on its edge. */
export const GAP = 0.03;

const usual = (): Clear => ({ ...OPEN, thumbs: { ...OPEN.thumbs }, menu: { ...OPEN.menu } });

/** What the boxes leave free of a screen `width` by `height`, or `OPEN` where that is less. */
export function clearOf(width: number, height: number, bands: readonly Box[], left: Box | null, right: readonly Box[], menuButtons: readonly Box[] = [], kneeling = false): Clear {
	const out = usual();
	const { thumbs, menu } = out;
	for (const b of bands) {
		if ((b.top + b.bottom) / 2 < height / 2) out.top = Math.min(out.top, 1 - (2 * b.bottom) / height - GAP);
		else out.bottom = Math.min(out.bottom, (2 * b.top) / height - 1 - GAP);
	}
	if (left) thumbs.left = Math.min(thumbs.left, 1 - (2 * left.right) / width - GAP);
	for (const b of right) thumbs.right = Math.min(thumbs.right, (2 * b.left) / width - 1 - GAP);
	for (const b of left ? [left, ...right] : right) thumbs.below = Math.min(thumbs.below, (2 * b.top) / height - 1 - GAP);
	for (const b of menuButtons) {
		menu.left = Math.min(menu.left, 1 - (2 * b.right) / width - GAP);
		menu.above = Math.min(menu.above, 1 - (2 * b.bottom) / height - GAP);
	}
	menu.left = Math.max(menu.left, LEAST.left);
	out.top = Math.max(out.top, LEAST.top);
	out.bottom = Math.max(out.bottom, kneeling ? LEAST_KNEELING : LEAST.bottom);
	for (const side of ['left', 'right'] as const) thumbs[side] = Math.max(thumbs[side], LEAST[side]);
	return out;
}

/** Seconds between looks at the page: the layout seldom changes. */
const EVERY = 0.25;
/** How fast the framing takes up a change: a hint that comes or goes moves the picture gently. */
const RATE = 3;

/** The part of the screen the HUD and the touch buttons leave to the heir, followed as it changes (#651). */
export class ClearArea {
	readonly now: Clear = usual();
	private want: Clear = usual();
	private rest: Box | null = null;
	private wait = 0;

	/** `snap` takes a change up at once, as when a room opens. */
	follow(overlay: HTMLElement, dt: number, snap: boolean, kneeling = false): Clear {
		this.wait -= dt;
		if (snap || this.wait <= 0) {
			this.wait = EVERY;
			this.want = this.read(overlay, kneeling);
		}
		const k = snap ? 1 : 1 - Math.exp(-RATE * dt);
		for (const side of ['top', 'bottom', 'left', 'right'] as const) this.now[side] += (this.want[side] - this.now[side]) * k;
		for (const part of ['left', 'right', 'below'] as const) this.now.thumbs[part] += (this.want.thumbs[part] - this.now.thumbs[part]) * k;
		for (const part of ['left', 'above'] as const) this.now.menu[part] += (this.want.menu[part] - this.now.menu[part]) * k;
		return this.now;
	}

	private read(overlay: HTMLElement, kneeling: boolean): Clear {
		const frame = overlay.getBoundingClientRect();
		if (!frame.width || !frame.height) return usual();
		const boxes = (selector: string) =>
			[...overlay.querySelectorAll(selector)].flatMap((el) => {
				const b = el.getBoundingClientRect();
				return b.width && b.height ? [{ left: b.left - frame.left, top: b.top - frame.top, right: b.right - frame.left, bottom: b.bottom - frame.top }] : [];
			});
		const right = boxes(RIGHT);
		this.rest = right.length ? (boxes(LEFT)[0] ?? this.rest) : null;
		return clearOf(frame.width, frame.height, boxes(BANDS), this.rest, right, boxes(MENU), kneeling);
	}
}
