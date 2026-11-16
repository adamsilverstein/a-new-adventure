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
