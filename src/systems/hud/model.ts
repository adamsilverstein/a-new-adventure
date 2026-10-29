/** Pure HUD maths, kept out of the DOM code so it can be unit-tested. */

/**
 * Fill (0-1) for each heart container. Hearts can be fractional (the
 * damage-taken assist scales hits), so round to quarters rather than wholes.
 */
export function heartFills(hearts: number, maxHearts: number): number[] {
	const slots = Math.max(0, Math.ceil(maxHearts));
	const value = Math.round(Math.max(0, hearts) * 4) / 4;
	return Array.from({ length: slots }, (_, i) => Math.min(1, Math.max(0, value - i)));
}

/** "2.5" not "2.50", "3" not "3.00". */
export function formatHearts(hearts: number): string {
	return String(Math.round(Math.max(0, hearts) * 4) / 4);
}

/** Pouch sizes in coins. A room's props hold roughly 10-30, a chest 10-15. */
export const POUCH_TIERS = [1, 10, 30, 60] as const;

export interface PouchState {
	/** 0 empty, 1 a few coins, 2 decent, 3 fat, 4 bulging. Drives the bag's size. */
	tier: 0 | 1 | 2 | 3 | 4;
	/** A fat pouch, or any coins on a heir about to die: the bag strains and pulses. */
	atRisk: boolean;
}

export function pouchState(pouch: number, hearts: number): PouchState {
	let tier = 0;
	for (const min of POUCH_TIERS) if (pouch >= min) tier++;
	const lowHealth = hearts <= 1;
	return { tier: tier as PouchState['tier'], atRisk: tier >= 3 || (tier >= 1 && lowHealth) };
}

/** `grandmothers-boots` -> `Grandmothers boots`, for items with no registered name. */
export function prettifyId(id: string): string {
	const words = id.replace(/[-_]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

interface Spot {
	position(): { x: number; z: number };
	radius: number;
	enabled(): boolean;
}

/** The interactable player/ would use: the nearest enabled one whose radius covers the heir, on the XZ plane. */
export function nearestInteractable<T extends Spot>(items: readonly T[], at: { x: number; z: number }): T | null {
	let best: T | null = null;
	let bestD = Infinity;
	for (const item of items) {
		if (!item.enabled()) continue;
		const p = item.position();
		const d = Math.hypot(p.x - at.x, p.z - at.z);
		if (d <= item.radius && d < bestD) {
			best = item;
			bestD = d;
		}
	}
	return best;
}

const PAD_GLYPHS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'];

/** Short glyph text for a binding: `KeyE` -> `E`, `Enter` -> `Enter`, pad 3 -> `Y`. */
export function bindingGlyph(code: string | number): string {
	if (typeof code === 'number') return PAD_GLYPHS[code] ?? String(code);
	if (code.startsWith('Key')) return code.slice(3);
	if (code.startsWith('Digit')) return code.slice(5);
	return code.replace(/(Left|Right)$/, '').replace(/^Escape$/, 'Esc').replace(/^Mouse(\d)$/, 'M$1');
}

/** First keyboard binding that isn't a mouse button, else the first one. */
export function keyboardGlyph(codes: readonly string[]): string {
	const code = codes.find((c) => !c.startsWith('Mouse')) ?? codes[0];
	return code === undefined ? '?' : bindingGlyph(code);
}
