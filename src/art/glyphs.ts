/**
 * Glyphs two systems draw (#426): the on-screen controls, as touch/ shows them on its buttons and
 * hud/ and settings/ show them in a hint, and the spell glyphs. Each is the inside of an
 * `<svg viewBox="0 0 24 24">`, filled with `currentColor`.
 */

/** What a thumb can work on screen: the stick, the four action buttons, and Map and Pause (#425), each by its action. */
export type TouchControl = 'move' | 'attack' | 'dash' | 'cast' | 'interact' | 'map' | 'pause';

/** Glyph per spell id; anything else gets a spark. */
const SPELLS: Record<string, string> = {
	ember: 'M12 2c.8 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-4.2 2.8-5.4-.1 2 .8 3.3 2 3.7C11 8.4 11 5.3 12 2z',
};
const SPARK = 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z';

/** The path of a spell's glyph. */
export function spellGlyph(spellId: string | null | undefined): string {
	return SPELLS[spellId ?? ''] ?? SPARK;
}

const LINE = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"';

const CONTROLS: Record<Exclude<TouchControl, 'cast'>, string> = {
	// The stick: its ring, and the knob under the thumb.
	move: `<circle cx="12" cy="12" r="9.3" ${LINE}/><circle cx="12" cy="12" r="4.4"/>`,
	// A sword, point up and to the right.
	attack: `<path d="M21 3l-1.2 5.2-9.3 9.3-3-3 9.3-9.3z"/><path ${LINE} d="M5.2 12.2l6.6 6.6M7.6 16.4L3.8 20.2"/>`,
	// The wing hud/ draws for a dash charge.
	dash: '<path d="M2 15c5-1 9-4 12-10 1 2 1 4 0 6 3-1 6-3 8-6-1 8-7 14-20 14z"/>',
	// An open hand.
	interact:
		'<path d="M7.2 11.5V5.6a1.4 1.4 0 0 1 2.8 0V10h.7V3.9a1.4 1.4 0 0 1 2.8 0V10h.7V5a1.4 1.4 0 0 1 2.8 0v6.2h.7V8.3a1.4 1.4 0 0 1 2.8 0v6.2c0 4.3-2.6 7-6.6 7-3 0-4.8-1.2-6.3-3.6l-3-4.8a1.5 1.5 0 0 1 2.4-1.8z"/>',
	// A folded map.
	map: '<path d="M9 3.6L3 5.8v14.6l6-2.2 6 2.2 6-2.2V3.6l-6 2.2zm.9 2.1l4.2 1.5v10.9l-4.2-1.5z"/>',
	// Two bars.
	pause: '<path d="M6.5 4.5h3.6v15H6.5zM13.9 4.5h3.6v15h-3.6z"/>',
};

/** The glyph of an on-screen control. Cast carries its spell's glyph (`spellId`), as the button does. */
export function controlGlyph(control: TouchControl, spellId?: string | null): string {
	return control === 'cast' ? `<path d="${spellGlyph(spellId)}"/>` : CONTROLS[control];
}

/** A control's glyph as a whole `<svg>`, hidden from screen readers: the words beside it name it. */
export function controlSvg(control: TouchControl, className: string, spellId?: string | null): string {
	return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${controlGlyph(control, spellId)}</svg>`;
}
