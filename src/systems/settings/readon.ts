/** What reading a line needs of its element: a box that scrolls its text. */
export type ReadLine = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;

/** The line has more text than its box shows. Both heights are rounded, so one pixel over is a fit. */
export function runsOn(line: ReadLine): boolean {
	return line.scrollHeight > line.clientHeight + 1;
}

/**
 * Scrolls `lines` as one text, a row of text at a time (#530): on to the end of the first, then the next, and back
 * the same way. Lands on whole rows, so no row is left cut in half. `rowHeight` gives a line's row in px.
 */
export function readOn<T extends ReadLine>(lines: readonly T[], dir: 1 | -1, rowHeight: (line: T) => number): void {
	const left = (l: T) => (dir > 0 ? l.scrollHeight - l.clientHeight - l.scrollTop : l.scrollTop) > 1;
	const line = (dir > 0 ? [...lines] : [...lines].reverse()).find((l) => runsOn(l) && left(l));
	if (!line) return;
	const row = rowHeight(line);
	// A browser may round the scroll it was given: a tenth of a row off still counts as on the row.
	const at = line.scrollTop / row;
	line.scrollTop = (dir > 0 ? Math.floor(at + 0.1) + 1 : Math.ceil(at - 0.1) - 1) * row;
}
