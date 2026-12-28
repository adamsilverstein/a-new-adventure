/** Pure HUD maths, kept out of the DOM code so it can be unit-tested. */

import type { TouchControl } from '@art/glyphs';
import type { Bindings } from '../../core/input/bindings';
import type { InputDevice } from '../../core/input/input';
import type { ItemSource } from '../../core/types';

/**
 * Fill (0-1) for each heart container. Hearts can be fractional (the
 * damage-taken assist scales hits), so round to quarters rather than wholes.
 */
export function heartFills(hearts: number, maxHearts: number): number[] {
	const value = Math.round(Math.max(0, hearts) * 4) / 4;
	return heartCaps(maxHearts).map((cap, i) => Math.min(cap, Math.max(0, value - i)));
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

/** Near death: the pouch strains, and a hit is read out over anything else. */
export const lowHealth = (hearts: number): boolean => hearts <= 1;

export function pouchState(pouch: number, hearts: number): PouchState {
	let tier = 0;
	for (const min of POUCH_TIERS) if (pouch >= min) tier++;
	return { tier: tier as PouchState['tier'], atRisk: tier >= 3 || (tier >= 1 && lowHealth(hearts)) };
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

/**
 * Whether the bubble over what Interact would use is worth its place on screen (#703). Never in a fight. On touch the Use
 * button already says it, so there it needs words of its own (`labelled`), or a second thing in reach to tell apart.
 */
export function showsPrompt(at: { fight: boolean; touch: boolean; labelled: boolean; inReach: number }): boolean {
	return !at.fight && (!at.touch || at.labelled || at.inReach > 1);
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

/**
 * What a hint shows for an input (#426): a key or pad button by its short name, or the on-screen control
 * a thumb would use, drawn as that control's glyph. Cast's glyph is its spell's.
 */
export type Cap = string | { control: TouchControl; spell?: string | null };

/** The pad button a hint falls back on when the action has none bound. */
const PAD_FALLBACK = { interact: 3, cast: 4, attack: 2 } as const;

/** The cap for Use, Cast or Attack on `device`: the first binding, so remaps show, or the on-screen button on touch, which has no bindings. */
export function actionCap(bindings: Bindings, device: InputDevice, action: 'interact' | 'cast' | 'attack', spell?: string | null): Cap {
	if (device === 'touch') return action === 'cast' ? { control: action, spell } : { control: action };
	return device === 'gamepad' ? bindingGlyph(bindings.gamepad[action][0] ?? PAD_FALLBACK[action]) : keyboardGlyph(bindings.keyboard[action]);
}

/** How long the heir stands against a bramble before the hint says to cut it. */
export const LEAN_SECONDS = 0.5;
/** Past the bramble's own radius: the heir's, and a little for the gap between the two. */
const LEAN_REACH = 0.5;
/** How much nearer, in metres, another bramble must be to take over from the one the heir leans on. */
const LEAN_KEEP = 0.3;

/**
 * The bramble the heir stands against, or null: the nearest in touch, unless they are walking off or along it.
 * `move` is the way they are pressing, (0, 0) for standing still. `was` is the last frame's: between two hedges as
 * near, the nearest changed on every frame and the key with it (#741).
 */
export function leanedOn<T extends { radius: number; position(): { x: number; z: number } }>(brambles: readonly T[], heir: { x: number; z: number }, move: { x: number; y: number }, was: T | null = null): T | null {
	let best: T | null = null;
	let bestD = Infinity;
	for (const b of brambles) {
		const p = b.position();
		const [dx, dz] = [p.x - heir.x, p.z - heir.z];
		const off = Math.hypot(dx, dz);
		const d = off - (b === was ? LEAN_KEEP : 0);
		if (off > b.radius + LEAN_REACH || d >= bestD) continue;
		const speed = Math.hypot(move.x, move.y);
		if (speed > 0 && off > 0 && (move.x * dx + move.y * dz) / (speed * off) < 0.5) continue;
		best = b;
		bestD = d;
	}
	return best;
}

/** Tells two caps apart, so a hint is redrawn only when what it shows changes. */
export function capId(cap: Cap): string {
	return typeof cap === 'string' ? cap : `touch:${cap.control}:${cap.spell ?? ''}`;
}

/**
 * A line with a cap in it, split round the cap: `line` is the string with `{key}` filled by `hole`.
 * A named key stays in the words, so the line is one piece of text as it always was.
 */
export function lineRoundCap(line: string, hole: string, cap: Cap): (string | Cap)[] {
	if (typeof cap === 'string') return [line.split(hole).join(cap)];
	const [before = '', ...after] = line.split(hole);
	return [before, cap, after.join('')].filter((part) => part !== '');
}

/**
 * Capacity (0-1) of each heart container. `maxHearts` can be fractional
 * (heartwood acorns add part hearts), so the last container may be partial
 * and draws a part outline, rounded to quarters like the fill.
 */
export function heartCaps(maxHearts: number): number[] {
	const max = Math.round(Math.max(0, maxHearts) * 4) / 4;
	const slots = Math.max(0, Math.ceil(max));
	return Array.from({ length: slots }, (_, i) => Math.min(1, max - i));
}

/** Share of a cooldown still to run, 1 just after a cast down to 0 when ready. */
export function cooldownLeft(now: number, endsAt: number, durationSeconds: number): number {
	if (durationSeconds <= 0 || now >= endsAt) return 0;
	return Math.min(1, (endsAt - now) / durationSeconds);
}

/** "Fleet feather" for the first copy, "Fleet feather x2" from the second. */
export function stackLabel(name: string, stack: number | undefined): string {
	return stack !== undefined && stack >= 2 ? `${name} x${stack}` : name;
}

/** Guardian health as a share of its maximum, 0-1. */
export function healthShare(health: number, maxHealth: number): number {
	if (maxHealth <= 0) return 0;
	return Math.min(1, Math.max(0, health / maxHealth));
}

/** Where a world-anchored bubble sits on screen: NDC from `Vector3.project` to pixels, clamped inside the edges. */
export function bubblePlacement(ndc: { x: number; y: number; z: number }, width: number, height: number, margin: number): { x: number; y: number; visible: boolean } {
	// Behind the camera the projection mirrors: keep the bubble off rather than at a wrong spot.
	if (ndc.z > 1) return { x: 0, y: 0, visible: false };
	const x = ((ndc.x + 1) / 2) * width;
	const y = ((1 - ndc.y) / 2) * height;
	return {
		x: Math.min(width - margin, Math.max(margin, x)),
		y: Math.min(height - margin, Math.max(margin * 2, y)),
		visible: true,
	};
}

/** How far a bubble above its speaker may come down from its anchor, as a share of the way to the feet: the anchor sits a little over the head. */
export const BUBBLE_HEAD_ROOM = 0.2;
/** Narrowest a bubble beside its speaker gets, in em; with less room it stays above. */
export const BUBBLE_SIDE_MIN_EM = 8;

/** Where a world bubble sits against its speaker (#339): above, or beside when above would cover them. */
export type BubbleSide = { side: 'above' } | { side: 'left' | 'right'; x: number; width: number };

/** A box on screen, in px. */
export interface ScreenRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/**
 * A bubble beside its speaker on `side`, narrowed to the room there: `x` is
 * its near edge and `width` its widest, border included. Null when the room
 * is under BUBBLE_SIDE_MIN_EM. Half the speaker's width on screen comes from
 * their height (head to feet): wide enough for the troll and its club, never
 * under an em.
 */
export function bubbleBeside(
	side: 'left' | 'right',
	head: { x: number; y: number },
	feet: { x: number; y: number },
	bubbleWidth: number,
	gap: number,
	screenWidth: number,
	margin: number,
	em: number,
): { side: 'left' | 'right'; x: number; width: number } | null {
	const half = Math.max(em, Math.max(0, feet.y - head.y) * 0.65);
	const x = side === 'right' ? head.x + half + gap : head.x - half - gap;
	const room = side === 'right' ? screenWidth - margin - x : x - margin;
	return room < BUBBLE_SIDE_MIN_EM * em ? null : { side, x, width: Math.min(room, bubbleWidth) };
}

/**
 * Which side of its speaker a world bubble goes (#339). Above while, held
 * below `top`, its foot still clears the speaker's head. Otherwise (a tall
 * bubble at a big text size, a speaker near the top of the screen) it goes
 * beside them (bubbleBeside): the right, unless it can't take the bubble
 * whole and the left has more room, since the top left holds the hearts and
 * the pouch. `head` is the bubble's anchor and `feet` the ground under it,
 * both in px; `bubble` is its size above, `gap` the space to its anchor
 * above in px, and `besideGap` the space to the speaker beside.
 *
 * `was` is the side it had last frame. A bubble keeps its side while that
 * still has room, and only goes back above with an em to spare, so a panning
 * camera doesn't flip or rewrap it from frame to frame.
 *
 * `floor` is the lowest its foot may sit while the interact key cap stands
 * over the speaker (bubbleOverCap): then it is above only while it clears
 * the cap, and comes back with half an em to spare.
 */
export function bubbleSide(
	head: { x: number; y: number },
	feet: { x: number; y: number },
	bubble: { width: number; height: number },
	gap: number,
	besideGap: number,
	screen: { width: number; height: number },
	top: number,
	margin: number,
	em: number,
	was: BubbleSide['side'] = 'above',
	floor?: number,
): BubbleSide {
	const body = Math.max(0, feet.y - head.y);
	const foot = Math.max(head.y, top + bubble.height + gap) - gap;
	const spare = was === 'above' ? 0 : em;
	if (floor === undefined ? foot <= head.y + BUBBLE_HEAD_ROOM * body - spare : foot <= floor - spare / 2) return { side: 'above' };
	const beside = (side: 'left' | 'right') => bubbleBeside(side, head, feet, bubble.width, besideGap, screen.width, margin, em);
	if (was !== 'above') {
		const kept = beside(was);
		if (kept) return kept;
	}
	const right = beside('right');
	const left = beside('left');
	const onRight = !!right && (right.width >= bubble.width || right.width + em >= (left?.width ?? 0));
	return (onRight ? right : (left ?? right)) ?? { side: 'above' };
}

/**
 * The topmost a bubble spanning `left` to `right` may sit: under `top` and
 * under every rect in `clear` it would cross (#339): the heir's name and an
 * always-on minimap on the right, the hearts and the pouch on the left,
 * with `gap` px under each.
 */
export function clearBelow(left: number, right: number, clear: ScreenRect[], top: number, gap = 0): number {
	return clear.reduce((low, r) => (r.left < right && left < r.right ? Math.max(low, r.bottom + gap) : low), top);
}

/**
 * The lowest a box spanning `left` to `right` may reach: over `bottom` and over every rect in `clear` it would
 * cross, with `gap` px above each. The on-screen buttons on a phone (#477).
 */
export function clearAbove(left: number, right: number, clear: ScreenRect[], bottom: number, gap = 0): number {
	return clear.reduce((high, r) => (r.left < right && left < r.right ? Math.min(high, r.top - gap) : high), bottom);
}

/** The span between the top corners of a screen `width` wide, `gap` px in from each. Where it is too narrow for a box, that goes under them (`clearBelow`). */
export function headRoom(corners: ScreenRect[], width: number, gap: number): { left: number; right: number } {
	const middle = width / 2;
	return {
		left: Math.max(0, ...corners.filter((c) => c.left < middle).map((c) => c.right)) + gap,
		right: Math.min(width, ...corners.filter((c) => c.left >= middle).map((c) => c.left)) - gap,
	};
}

/** Whether two boxes share any ground. */
export function crosses(a: ScreenRect, b: ScreenRect): boolean {
	return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** Seconds a part of the HUD stays thin after the last wind-up behind it, so two casters taking turns don't make it flicker (#769). */
export const THIN_HOLD_SECONDS = 0.3;
/** Seconds the hearts and the coins stay solid after they change. */
export const NEWS_SECONDS = 1;

/** Seconds a part of the HUD has left to be thin, 0 when solid: `hides` while an enemy winding up is behind it, `needed` while it says something that can't wait. */
export function thinLeft(was: number, dt: number, hides: boolean, needed: boolean): number {
	if (needed) return 0;
	return hides ? THIN_HOLD_SECONDS : Math.max(0, was - dt);
}

/** The middle, top and most width of a box at the head of the screen: between the top corners where they leave it `least`, else under them, and there beside the `bodies` it would cover. */
export function headSpot(size: { width: number; height: number }, corners: ScreenRect[], width: number, edge: number, em: number, least: number, bodies: ScreenRect[] = []): { x: number; y: number; width: number } {
	const { left, right } = headRoom(corners, width, em);
	if (right - left >= Math.min(size.width, least)) {
		const w = Math.min(size.width, right - left);
		return { x: Math.min(right - w / 2, Math.max(left + w / 2, width / 2)), y: edge, width: w };
	}
	const under = (from: number, to: number) => {
		const w = Math.min(size.width, to - from);
		const x = Math.min(to - w / 2, Math.max(from + w / 2, width / 2));
		return { x, y: clearBelow(x - w / 2, x + w / 2, corners, edge, em / 2), width: w };
	};
	const middle = under(edge, width - edge);
	const box = { left: middle.x - middle.width / 2, right: middle.x + middle.width / 2, top: middle.y, bottom: middle.y + size.height };
	if (!bodies.some((b) => crosses(box, b))) return middle;
	const before = Math.min(...bodies.map((b) => b.left)) - em / 2;
	const after = Math.max(...bodies.map((b) => b.right)) + em / 2;
	const [from, to] = before - edge > width - edge - after ? [edge, before] : [after, width - edge];
	return to - from >= Math.min(size.width, least) ? under(from, to) : middle;
}

/** Where the ancestor's letter stands (#634), or a fighting lesson's line (#664). */
export interface LetterPlace {
	at: 'foot' | 'head';
	shown: boolean;
	/** Out of sight: seconds this end has been free without a break. */
	free: number;
	/** Out of sight: seconds since it was put at this end. */
	waited: number;
}

/** Out of sight, the letter returns once its end has stayed free this long, and tries the other end this often. */
export const LETTER_RETURN_SECONDS = 0.3;
/** An end that was free and is taken again is left this soon. */
const LETTER_FLICKER_SECONDS = 0.1;

/**
 * The letter's next place. In sight, it swaps ends when something is under it, and goes out of sight with both ends
 * taken. From there it returns only to an end that stays free, so that it doesn't blink in a fight. `freeAt` lays the
 * letter out at the end it is asked about, so out of sight only one end is asked about per frame.
 */
export function placeLetter(was: LetterPlace, dt: number, freeAt: (at: LetterPlace['at']) => boolean): LetterPlace {
	const { at } = was;
	const other = at === 'head' ? 'foot' : 'head';
	if (was.shown) {
		if (freeAt(at)) return was;
		return { at: other, shown: freeAt(other), free: 0, waited: 0 };
	}
	// Free frames count too: an end that flickers would otherwise hold it for as long as the fight lasts.
	const waited = was.waited + dt;
	if (freeAt(at)) {
		const free = was.free + dt;
		return { at, shown: free >= LETTER_RETURN_SECONDS, free, waited };
	}
	return waited >= (was.free > 0 ? LETTER_FLICKER_SECONDS : LETTER_RETURN_SECONDS) ? { at: other, shown: false, free: 0, waited: 0 } : { at, shown: false, free: 0, waited };
}

/** Where a line said in a guardian's fight stands (#711): one of a few fixed places, or null while none is clear. */
export interface FightLinePlace {
	slot: number | null;
	/** Out of sight: seconds since a place was last clear for long enough, or since it went. */
	waited: number;
	/** The top left corner, in px. Kept while it is out of sight. */
	at?: { x: number; y: number };
}

/** The middle of the foot and the head first, then the sides. The foot's corners come last: on a phone the thumbs are there. */
const FIGHT_SLOTS = [
	['foot', 'middle'],
	['head', 'middle'],
	['half', 'left'],
	['half', 'right'],
	['head', 'left'],
	['head', 'right'],
	['foot', 'left'],
	['foot', 'right'],
] as const;

/**
 * The place for a line of `size`. It stays put while its place is clear of `fight` (the bodies, and the warnings on
 * the ground), and else takes the first that is clear by an em, so that it doesn't hop from one near thing to the
 * next. `hud` are the boxes it stands above at the foot and under at the head. Gone, it is back as soon as a place
 * has been clear for a moment.
 */
export function placeFightLine(was: FightLinePlace, dt: number, size: { width: number; height: number }, screen: { width: number; height: number }, hud: ScreenRect[], fight: ScreenRect[], em: number): FightLinePlace {
	const edge = em / 2;
	const low = hud.filter((r) => r.top + r.bottom > screen.height);
	const high = hud.filter((r) => r.top + r.bottom <= screen.height);
	const spot = (slot: number, room: number): { x: number; y: number } | null => {
		const [row, side] = FIGHT_SLOTS[slot]!;
		const x = side === 'middle' ? (screen.width - size.width) / 2 : side === 'left' ? edge : screen.width - edge - size.width;
		const [left, right] = [x, x + size.width];
		const y = row === 'half' ? Math.max((screen.height - size.height) / 2, clearBelow(left, right, high, edge, edge)) : row === 'foot' ? clearAbove(left, right, low, screen.height - edge, edge) - size.height : clearBelow(left, right, high, edge, edge);
		const box = { left, right, top: y, bottom: y + size.height };
		const near = { left: left - room, right: right + room, top: y - room, bottom: box.bottom + room };
		if (y < 0 || box.bottom > screen.height || x < 0 || hud.some((r) => crosses(box, r)) || fight.some((r) => crosses(near, r))) return null;
		return { x, y };
	};
	if (was.slot !== null) {
		const at = spot(was.slot, 0);
		if (at) return { slot: was.slot, waited: 0, at };
	}
	for (let slot = 0; slot < FIGHT_SLOTS.length; slot++) {
		const at = spot(slot, em);
		if (!at) continue;
		const waited = was.waited + dt;
		return was.slot !== null || waited >= LETTER_RETURN_SECONDS ? { slot, waited: 0, at } : { slot: null, waited, at: was.at };
	}
	return { slot: null, waited: 0, at: was.at };
}

/**
 * The interact prompt slid sideways off the HUD boxes in `clear` it would cross, rather than pushed down under them
 * (#515): at 200% text on a small phone, under the coins and "30 needed" the toll prompt sat on the heir. Returns the
 * prompt's new centre x, right of what it crosses or else left of it, while its span still holds `targetX` (so it
 * still hangs over what it names) and it stays on screen clear of every box; `box.left + box.right` over 2 when it
 * crosses nothing, and null when neither side works.
 */
export function slideClear(box: ScreenRect, clear: ScreenRect[], targetX: number, width: number, gap: number, edge: number): number | null {
	const hit = clear.filter((r) => crosses(box, r));
	const w = box.right - box.left;
	if (!hit.length) return box.left + w / 2;
	for (const left of [Math.max(...hit.map((r) => r.right)) + gap, Math.min(...hit.map((r) => r.left)) - gap - w]) {
		const moved = { ...box, left, right: left + w };
		if (left <= targetX && targetX <= left + w && left >= edge && left + w <= width - edge && !clear.some((r) => crosses(moved, r))) return left + w / 2;
	}
	return null;
}

/**
 * The interact key cap beside the guardian's name instead of under it (#515). `cap` is where it would hang, `by` the
 * guardian's boxes and `avoid` the HUD's top corners. Under the name it sat on the troll's head and chest at 200%
 * text on a phone. Returns the cap's foot centre (x, y), right of the boxes it crosses and level with them, else
 * left, or null when it crosses none or neither side fits on screen clear of `by` and `avoid`.
 */
export function capBeside(cap: ScreenRect, by: ScreenRect[], avoid: ScreenRect[], width: number, gap: number, edge: number): { x: number; y: number } | null {
	const hit = by.filter((r) => crosses(cap, r));
	if (!hit.length) return null;
	const top = Math.min(...hit.map((r) => r.top));
	const bottom = Math.max(...hit.map((r) => r.bottom));
	const w = cap.right - cap.left;
	const h = cap.bottom - cap.top;
	const y = Math.max(edge + h, (top + bottom + h) / 2);
	for (const x of [Math.max(...hit.map((r) => r.right)) + gap + w / 2, Math.min(...hit.map((r) => r.left)) - gap - w / 2]) {
		const box = { left: x - w / 2, right: x + w / 2, top: y - h, bottom: y };
		if (box.left >= edge && box.right <= width - edge && ![...by, ...avoid].some((r) => crosses(box, r))) return { x, y };
	}
	return null;
}

/**
 * The key cap off the heir (#665, #703): `cap` is where it would hang over its bramble, door or chest, which an heir
 * south of a hedge or at a north door stands under. Returns its foot centre over their head, beside them or under
 * their feet: the nearest that fits on `screen` clear of `avoid`. Null when it isn't on them, or nothing fits.
 */
export function capOffHeir(cap: ScreenRect, heir: ScreenRect, avoid: ScreenRect[], screen: { width: number; height: number }, gap: number, edge: number): { x: number; y: number } | null {
	if (!crosses(cap, heir)) return null;
	const [w, h] = [cap.right - cap.left, cap.bottom - cap.top];
	const x = (cap.left + cap.right) / 2;
	const level = Math.max(edge + h, Math.min(screen.height - edge, (heir.top + heir.bottom + h) / 2));
	const spots = [
		{ x, y: heir.top - gap },
		{ x: heir.right + gap + w / 2, y: level },
		{ x: heir.left - gap - w / 2, y: level },
		{ x, y: heir.bottom + gap + h },
	];
	const fits = (at: { x: number; y: number }) => {
		const box = { left: at.x - w / 2, right: at.x + w / 2, top: at.y - h, bottom: at.y };
		return box.left >= edge && box.right <= screen.width - edge && box.top >= edge && box.bottom <= screen.height - edge && !avoid.some((r) => crosses(box, r));
	};
	const far = (at: { x: number; y: number }) => Math.hypot(at.x - x, at.y - cap.bottom);
	return spots.filter(fits).sort((a, b) => far(a) - far(b))[0] ?? null;
}

interface Point {
	x: number;
	y: number;
}

/** The way from `a` to `b` round the box `m`: the points to go by, `b` last, or null when no way by corners that are `free` is open. */
function wayRound(a: Point, b: Point, m: ScreenRect, free: (p: Point) => boolean): Point[] | null {
	const crossed = (from: Point, to: Point) => {
		let [enter, leave] = [0, 1];
		for (const [start, run, low, high] of [[from.x, to.x - from.x, m.left, m.right], [from.y, to.y - from.y, m.top, m.bottom]] as const) {
			// Along an edge is not across.
			const ends = [low + 0.01 - start, high - 0.01 - start] as const;
			if (Math.abs(run) < 1e-6) {
				if (ends[0] >= 0 || ends[1] <= 0) return false;
				continue;
			}
			enter = Math.max(enter, Math.min(ends[0] / run, ends[1] / run));
			leave = Math.min(leave, Math.max(ends[0] / run, ends[1] / run));
		}
		return enter < leave;
	};
	const long = (way: Point[]) => way.reduce((sum, p, i) => sum + Math.hypot(p.x - (way[i - 1] ?? a).x, p.y - (way[i - 1] ?? a).y), 0);
	const ways = (from: Point, corners: Point[]): Point[][] =>
		crossed(from, b) ? corners.filter((c) => !crossed(from, c)).flatMap((c) => ways(c, corners.filter((o) => o !== c)).map((way) => [c, ...way])) : [[b]];
	const corners = [m.left, m.right].flatMap((x) => [m.top, m.bottom].map((y) => ({ x, y }))).filter(free);
	return ways(a, corners).sort((p, q) => long(p) - long(q))[0] ?? null;
}

/** How far off, in px, an heir coming at the key cap makes it move when it has no room beside it. */
const CAP_NOTICE = 100;
/** Room in px the key cap wants above it while it is over the heir. */
const CAP_HEADROOM = 40;

/**
 * Where the key cap goes this frame (#741): its foot centre was at `was`, and it would hang at `cap`. While the heir is
 * there it stays put, pushed along if they walk into it. Once they are gone it slides back round them, `step` px at
 * most (Infinity for reduced motion: one jump). It starts at `capOffHeir`'s nearest free place, and goes there at once
 * when its own is no longer free of `avoid` and `screen`'s edge.
 */
export function steadyCap(was: Point | null, cap: ScreenRect, heir: ScreenRect, avoid: ScreenRect[], screen: { width: number; height: number }, gap: number, edge: number, step: number): Point {
	const [w, h] = [cap.right - cap.left, cap.bottom - cap.top];
	const place = { x: (cap.left + cap.right) / 2, y: cap.bottom };
	const start = capOffHeir(cap, heir, avoid, screen, gap, edge) ?? place;
	if (!was) return start;
	// Its foot is off the heir anywhere outside this.
	const m = { left: heir.left - gap - w / 2, right: heir.right + gap + w / 2, top: heir.top - gap, bottom: heir.bottom + gap + h };
	const inside = (p: Point, r: ScreenRect) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
	const on = (p: Point) => inside(p, m);
	const free = (p: Point) => {
		const box = { left: p.x - w / 2, right: p.x + w / 2, top: p.y - h, bottom: p.y };
		return box.left >= edge && box.right <= screen.width - edge && box.top >= edge && box.bottom <= screen.height - edge && !avoid.some((r) => crosses(box, r));
	};
	const far = (p: Point) => Math.hypot(p.x - was.x, p.y - was.y);
	// Out of the heir, and of any HUD box the scrolling room has carried it into, by the shortest way.
	const taken = [m, ...avoid.map((r) => ({ left: r.left - w / 2 - 0.01, right: r.right + w / 2 + 0.01, top: r.top - 0.01, bottom: r.bottom + h + 0.01 }))].filter((r) => inside(was, r));
	const out = taken.flatMap((r) => [{ ...was, x: r.left }, { ...was, x: r.right }, { ...was, y: r.top }, { ...was, y: r.bottom }]);
	const pushed = (taken.length ? out : [was]).filter((p) => !on(p) && free(p)).sort((a, b) => far(a) - far(b))[0];
	if (!pushed) return start;
	// By a wall or the HUD there is no room to be pushed aside, so it makes way over or under them while they come.
	const aside = place.x + Math.sign(place.x - (m.left + m.right) / 2) * (m.right - m.left);
	const near = place.x > m.left - CAP_NOTICE && place.x < m.right + CAP_NOTICE && place.y > m.top && place.y < m.bottom;
	const over = near && !free({ x: aside, y: place.y }) ? [m.top, m.bottom].map((y) => ({ x: place.x, y })).filter(free).sort((a, b) => far(a) - far(b))[0] : null;
	// Over an heir on their way up to the top of the screen, it makes way beside them.
	const above = on(place) ? pushed : place;
	const squeezed = above.x > m.left && above.x < m.right && above.y <= m.top + 1 && above.y > m.top - CAP_HEADROOM && !free({ x: above.x, y: above.y - CAP_HEADROOM });
	const beside = squeezed ? [m.left, m.right].map((x) => ({ x, y: above.y })).filter(free).sort((a, b) => far(a) - far(b))[0] : null;
	const goal = beside ?? over ?? (on(place) ? null : place);
	if (!goal) return pushed;
	let at = pushed;
	const room = Math.max(step * 0.6, step - far(pushed));
	let left = room;
	const way = wayRound(at, goal, m, free) ?? [goal];
	for (const next of way) {
		const length = Math.hypot(next.x - at.x, next.y - at.y);
		if (length > left) {
			at = { x: at.x + ((next.x - at.x) * left) / length, y: at.y + ((next.y - at.y) * left) / length };
			break;
		}
		at = next;
		left -= length;
	}
	// Past a corner of the HUD one way at a time.
	const along = (from: number, to: number) => from + Math.max(-room, Math.min(room, to - from));
	const { x, y } = pushed;
	const steps = [at, { x, y: along(y, way[0]!.y) }, { x: along(x, way[0]!.x), y }].filter((p, i) => i === 0 || p.x !== x || p.y !== y);
	return steps.find((p) => !on(p) && free(p)) ?? start;
}

/**
 * What a card too tall for the screen gives up, in turn. First its spare space (`tight`), then the river's mark: its
 * picture, so its name is alone, and then the name, for a screen reader only. Last the painted heir's side (`wide`). Never
 * the line or the button.
 */
export const CARD_FITS = [
	{ room: null, turn: 'full' },
	{ room: 'tight', turn: 'full' },
	{ room: 'tight', turn: 'name' },
	{ room: 'tight', turn: 'heard' },
	{ room: 'wide', turn: 'heard' },
] as const;

/**
 * Whether the card's parts are off each other and between `head` and `foot`, inside its padding: a card any taller scrolls
 * to its button and loses its top (#826). To the pixel, as the parts are measured in whole ones.
 */
export function cardFits(parts: readonly { top: number; bottom: number }[], head: number, foot: number): boolean {
	const down = [...parts].sort((a, b) => a.top - b.top);
	return down.every((p, i) => p.top >= head - 1 && p.bottom <= foot + 1 && (i === 0 || p.top >= down[i - 1]!.bottom));
}

/**
 * How a bubble above its speaker gets over the interact key cap. The cap
 * hangs over whatever the heir can use, which is often the speaker, at a
 * height of its own (the troll's is a metre over his line), so the bubble
 * goes by the cap's box and not by a set lift. `anchorY` is the bubble's
 * anchor, `left` to `right` its span, `under` the topmost it may sit and
 * `rest` its usual space to the anchor, all in px.
 *
 * With no cap where the bubble would sit, `gap` is `rest`. Otherwise `gap`
 * lifts its foot to `rest` above the cap, and `floor` is the lowest that
 * foot may come (bubbleSide): held lower than that by the top HUD, it goes
 * beside its speaker instead.
 */
export function bubbleOverCap(anchorY: number, left: number, right: number, height: number, cap: ScreenRect | null, under: number, rest: number, em: number): { gap: number; floor?: number } {
	const foot = Math.max(anchorY - rest, under + height);
	// The tail hangs under the foot, inside `rest`.
	if (!cap || !crosses(cap, { left, right, top: foot - height, bottom: foot + rest })) return { gap: rest };
	return { gap: Math.max(rest, anchorY - cap.top + rest), floor: cap.top - 0.1 * em };
}

/**
 * The middle of a bubble beside its speaker, moved off the interact key cap
 * when it would cover it: under the cap or over it, whichever is nearer and
 * has the height, between `top` and `foot`. `y` is where it would sit
 * (bubbleSideY) and `left` to `right` its span. `off` is how many px that
 * leaves past `foot`: with no room either way it goes under the cap. `onCap`
 * is the lowest it can sit and still be whole on screen, across the cap.
 */
export function bubbleSideClearOfCap(y: number, left: number, right: number, height: number, cap: ScreenRect | null, top: number, foot: number, gap: number): { y: number; off: number; onCap: number } {
	const onCap = Math.max(top, foot - height) + height / 2;
	const off = (low: number) => Math.max(0, low + height - foot);
	if (!cap || !crosses(cap, { left, right, top: y - height / 2, bottom: y + height / 2 })) return { y, off: off(top), onCap };
	const below = Math.max(top, cap.bottom + gap);
	const above = Math.min(foot, cap.top - gap);
	const spots = [
		...(foot - below >= height ? [Math.max(y, below + height / 2)] : []),
		...(above - top >= height ? [Math.min(y, above - height / 2)] : []),
	].sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
	return spots.length ? { y: spots[0]!, off: 0, onCap } : { y: below + height / 2, off: off(below), onCap };
}

/**
 * The side a bubble beside its speaker takes: its own while that is whole on screen, failing that the other
 * if it keeps more of the bubble on. `other` is null when it wasn't tried. A tie keeps the bubble's own side.
 */
export function besideKeepingMore<T extends { off: number }>(mine: T, other: T | null): T {
	return other && other.off < mine.off ? other : mine;
}

/** The middle of a bubble beside its speaker: level with their middle, but whole between `top` and `foot`. With no room for that, its top stays at `top`. */
export function bubbleSideY(head: number, feet: number, height: number, top: number, foot: number): number {
	const low = top + height / 2;
	const high = foot - height / 2;
	return high < low ? low : Math.min(high, Math.max(low, (head + feet) / 2));
}

/** Longest lone frame the card counts, so a hitch on boot or death can't eat the card unseen. */
export const CARD_HITCH_SECONDS = 0.1;

export interface SoundHintState {
	/** A generation card is up. */
	card: boolean;
	/** The player is on a gamepad. */
	pad: boolean;
	/** audio/ is still waiting on a key, click or tap to start the sound. */
	waiting: boolean;
	/** The hint is up now. */
	showing: boolean;
	/** The hint has been up before this session. */
	shownBefore: boolean;
}

/**
 * Whether the card says how to get sound (#418). A pad sends no DOM event, so
 * some browsers never start the sound from it. Shown on the first card that
 * finds a pad in use and the sound waiting, and kept for the rest of that card.
 */
export function showsSoundHint(s: SoundHintState): boolean {
	if (!s.card || !s.pad || !s.waiting) return false;
	return s.showing || !s.shownBefore;
}

/**
 * Seconds of card a frame counts. A lone long frame is a hitch and counts at
 * most `CARD_HITCH_SECONDS`; once the frame before was slow too, the machine is
 * just slow, so frames count in full and the card keeps to real time (#169).
 */
export function cardFrameSeconds(realDt: number, lastFrameSlow: boolean): number {
	return realDt > CARD_HITCH_SECONDS && !lastFrameSlow ? CARD_HITCH_SECONDS : realDt;
}

/** The price in a prompt's label ("Pay 30" -> 30), or null when it names none. */
export function promptCost(label: string): number | null {
	const digits = /\d+/.exec(label);
	return digits ? Number(digits[0]) : null;
}

/** Runs whose first perched caster gets the deflect hint, until the family has sent a bolt back. */
export const DEFLECT_HINT_RUNS = 3;

/** What the family knows about deflecting, saved in hud/'s kingdom slice. */
export interface DeflectLessons {
	/** Runs the hint has been shown in. */
	shown: number;
	/** A bolt has been sent back at least once. */
	deflected: boolean;
	/** Generation the hint last showed in: one heir is one run, so a reload mid-run doesn't count it twice. */
	generation?: number;
}

/** Whether a perched caster met by the heir of `generation` should bring up the deflect hint. */
export function wantsDeflectHint(lessons: DeflectLessons, generation: number): boolean {
	return !lessons.deflected && lessons.generation !== generation && lessons.shown < DEFLECT_HINT_RUNS;
}

/** What the family knows about breaking a tank open, saved beside it. Until `broken`, every tank that gets up brings the hint. */
export interface ArmourLessons {
	shown: number;
	/** A dash strike has knocked a tank's boat off at least once. */
	broken: boolean;
	generation?: number;
}

/** Blows Old Tollan's hide turns before a hint says what to wait for. */
export const CLUB_HINT_BLOWS = 3;

/** What an heir knows about Old Tollan's club, saved beside it. */
export interface ClubLessons {
	shown: number;
	/** The heir who last struck him while he lay open. */
	struck?: number;
	generation?: number;
}

/** Once a life, for an heir who has yet to strike him while he lies open. */
export function wantsClubHint(lessons: ClubLessons, generation: number): boolean {
	return lessons.generation !== generation && lessons.struck !== generation;
}

/** Finds an ancestor left: handed down, not found. */
const HANDED_DOWN: ReadonlySet<ItemSource> = new Set(['inherited-chest', 'stash', 'relic']);

/**
 * Whether a grant should bring up the Cast line: a find that gave the heir a spell they had none of.
 * `before` and `now` are the spell in the slot either side of the grant (#417).
 */
export function teachesCast(source: ItemSource, before: string | null, now: string | null): boolean {
	return now !== null && before === null && !HANDED_DOWN.has(source);
}

/**
 * Whether a guardian's talk prompt closing means its fight began. `talkOpen` is null when the prompt
 * is gone (the room is being left). guardian/ also closes it when the heir goes down, which is no fight.
 */
export function parleyEnded(wasOpen: boolean, talkOpen: boolean | null, heirUp: boolean): boolean {
	return wasOpen && talkOpen === false && heirUp;
}

/**
 * Whether the seal a just-resolved guardian keeps still stands, so the outcome can point on to it.
 * guardian/ names that seal on `guardian:resolved` (#285); without it, the M2 rule: no seal broken anywhere.
 */
export function sealStands(seal: { broken: boolean } | undefined, seals: Record<string, { broken: boolean } | undefined>): boolean {
	return seal ? !seal.broken : !Object.values(seals).some((s) => s?.broken);
}
