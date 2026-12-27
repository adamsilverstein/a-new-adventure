/** Width and height in px. */
export interface Size {
	width: number;
	height: number;
}

/**
 * Where to put a label's anchor so the whole label stays `margin` px inside a
 * `screen`-sized overlay (#339). `align` is where the anchor sits in the label,
 * as shares of its size: { x: 0.5, y: 0.5 } for a label centred on it,
 * { x: 0.5, y: 1 } for one hanging above it. A label bigger than the screen
 * keeps its start (left or top) in view.
 */
export function keepOnScreen(at: { x: number; y: number }, size: Size, screen: Size, margin = 8, align = { x: 0.5, y: 0.5 }): { x: number; y: number } {
	const axis = (p: number, length: number, span: number, share: number) => {
		const low = margin + share * length;
		const high = span - margin - (1 - share) * length;
		return high < low ? low : Math.min(high, Math.max(low, p));
	};
	return { x: axis(at.x, size.width, screen.width, align.x), y: axis(at.y, size.height, screen.height, align.y) };
}

export interface ScreenRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** What stands in the HUD's top corners, and any overlay box another system marks `data-keep-clear="true"`: what a label keeps off. */
export const KEEP_CLEAR = '.hud-tl > *, .hud-tr, [data-keep-clear="true"]';

/** Where these boxes of the overlay are, in its px. Those not laid out are left out. */
export function overlayBoxes(overlay: HTMLElement, boxes = KEEP_CLEAR): ScreenRect[] {
	const from = overlay.getBoundingClientRect();
	return [...overlay.querySelectorAll<HTMLElement>(boxes)]
		.map((e) => e.getBoundingClientRect())
		.filter((r) => r.width > 0 && r.height > 0)
		.map((r) => ({ left: r.left - from.left, top: r.top - from.top, right: r.right - from.left, bottom: r.bottom - from.top }));
}

/** Px of `a` that `b` covers. */
export function overlap(a: ScreenRect, b: ScreenRect): number {
	return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
}
