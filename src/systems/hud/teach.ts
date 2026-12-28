import { controlSvg, type TouchControl } from '@art/glyphs';
import type { Bindings } from '@core/input/bindings';
import type { InputDevice } from '@core/input/input';
import { bindingGlyph, capId, keyboardGlyph, type Cap } from './model';

export type TeachDevice = InputDevice;
/** A fighting lesson shown as one line until the heir has done it: sending a bolt back, breaking a tank open, waiting for Old Tollan's club to stick. */
export type Lesson = 'deflect' | 'armour' | 'club';
const LESSONS: readonly string[] = ['deflect', 'armour', 'club'] satisfies Lesson[];
export const isLesson = (mode: string): mode is Lesson => LESSONS.includes(mode);
export type TeachStep = 'move' | 'attack' | 'dash' | 'interact';

export const TEACH_STEPS: readonly TeachStep[] = ['move', 'attack', 'dash', 'interact'];

/**
 * The caps for each first-run step on a device. Keys and pad buttons are read from the live bindings so
 * remaps show. Touch has no bindings: each step is the on-screen control that does it (#426).
 */
export function teachKeys(bindings: Bindings, device: TeachDevice): Record<TeachStep, Cap[]> {
	if (device === 'touch') {
		const control = (step: TouchControl): Cap[] => [{ control: step }];
		return { move: control('move'), attack: control('attack'), dash: control('dash'), interact: control('interact') };
	}
	if (device === 'gamepad') {
		const pad = (a: keyof Bindings['gamepad'], fallback: number) => [bindingGlyph(bindings.gamepad[a][0] ?? fallback)];
		return { move: ['L stick'], attack: pad('attack', 2), dash: pad('dash', 0), interact: pad('interact', 3) };
	}
	const k = bindings.keyboard;
	const move = [k.moveUp, k.moveLeft, k.moveDown, k.moveRight].map((codes) => keyboardGlyph(codes));
	// A click attack aims at the cursor, so it is worth naming beside the key.
	const attack = [keyboardGlyph(k.attack), ...(k.attack.includes('Mouse0') ? ['Click'] : [])];
	return { move, attack, dash: [keyboardGlyph(k.dash)], interact: [keyboardGlyph(k.interact)] };
}

/**
 * Draws `cap` in a key cap element: a key's or pad button's name as text, an on-screen control as its glyph.
 * The glyph is wordless, so where no word beside it says what it is, `name` does, for screen readers.
 */
export function fillCap(el: HTMLElement, cap: Cap, name?: string): void {
	if (typeof cap === 'string') {
		if (el.dataset.control) {
			delete el.dataset.control;
			el.removeAttribute('role');
			el.removeAttribute('aria-label');
		}
		el.textContent = cap;
		return;
	}
	el.dataset.control = cap.control;
	el.innerHTML = controlSvg(cap.control, 'hud-cap-glyph', cap.spell);
	if (name === undefined) {
		el.removeAttribute('role');
		el.removeAttribute('aria-label');
		return;
	}
	el.setAttribute('role', 'img');
	el.setAttribute('aria-label', name);
}

function capElement(cap: Cap, name?: string): HTMLElement {
	const el = document.createElement('kbd');
	fillCap(el, cap, name);
	return el;
}

/** A cap as words: the key's name, or the name a glyph was given. */
function capText(el: Element): string {
	return el.getAttribute('aria-label') ?? el.textContent ?? '';
}

/** Caps, then the words beside them. */
function rowText(row: Element): string {
	return [...[...row.querySelectorAll('kbd')].map(capText), row.querySelector('.hud-teach-label')!.textContent].filter((part) => part).join(' ');
}

/** Real seconds the first-run panel stays up if the heir never tries everything. */
export const TEACH_SECONDS = 20;
/** Real seconds it lingers once every step has been tried. */
export const TEACH_DONE_SECONDS = 1.5;
/** Real seconds the Cast line stays up. */
export const CAST_SECONDS = 6;
/** Real seconds the deflect line stays up: long enough for a perched caster's first bolt or two to arrive. */
export const DEFLECT_SECONDS = 12;

/**
 * First-run controls (#211): a small panel above the toasts listing move,
 * attack, dash and interact for the device in use. Each line ticks off once
 * it is tried, and the panel goes when all four are done or after
 * TEACH_SECONDS. The same panel later carries the Dash line after a fall into
 * the gap (#572), the one-line Cast hint and the deflect hint at the first
 * perched caster (#286).
 */
export class TeachPanel {
	readonly root = document.createElement('div');
	private readonly rows = new Map<TeachStep, HTMLElement>();
	private readonly castRow = document.createElement('p');
	private done = new Set<TeachStep>();
	private left = 0;
	private yielding = false;
	/** A Cast or deflect line took the Dash line's place, and the heir has yet to dash: it comes back after. */
	private dashWaits = false;
	/** Held only for room, not for something to read first: steps still tick while it is out of sight (#538). */
	countsWhileHeld = false;
	mode: 'none' | 'controls' | 'dash' | 'cast' | Lesson = 'none';

	constructor(labels: Record<TeachStep, string>) {
		this.root.className = 'hud-teach';
		this.root.id = 'hud-teach';
		this.root.hidden = true;
		const list = document.createElement('ul');
		for (const step of TEACH_STEPS) {
			const row = document.createElement('li');
			row.dataset.step = step;
			const caps = document.createElement('span');
			caps.className = 'hud-teach-keys';
			const label = document.createElement('span');
			label.className = 'hud-teach-label';
			label.textContent = labels[step];
			row.append(caps, label);
			list.append(row);
			this.rows.set(step, row);
		}
		this.castRow.className = 'hud-teach-cast';
		this.root.append(list, this.castRow);
	}

	/** Show the four controls for `device`. */
	showControls(keys: Record<TeachStep, Cap[]>, device: TeachDevice): void {
		this.mode = 'controls';
		this.dashWaits = false;
		this.done.clear();
		this.left = TEACH_SECONDS;
		this.root.dataset.mode = 'controls';
		for (const row of this.rows.values()) delete row.dataset.done;
		this.setKeys(keys, device);
		this.root.hidden = this.yielding;
	}

	/** The Dash line alone, after a fall into the gap (#572). It has no time limit: it goes once the heir dashes, and a Cast or deflect line only borrows its place. */
	showDash(keys: Record<TeachStep, Cap[]>, device: TeachDevice): void {
		this.mode = 'dash';
		this.dashWaits = false;
		this.left = Infinity;
		this.root.dataset.mode = 'dash';
		delete this.rows.get('dash')!.dataset.done;
		this.setKeys(keys, device);
		this.root.hidden = this.yielding;
	}

	/** The heir dashed: tick the Dash line off and let it go, or drop it if it is out of sight. */
	dashed(): void {
		this.dashWaits = false;
		if (this.mode !== 'dash') return;
		if (this.yielding) return this.hide();
		this.rows.get('dash')!.dataset.done = 'true';
		this.left = Math.min(this.left, TEACH_DONE_SECONDS);
	}

	/** Redraw the key caps, e.g. after the player picks up a gamepad. */
	setKeys(keys: Record<TeachStep, Cap[]>, device: TeachDevice): void {
		this.root.dataset.device = device;
		for (const step of TEACH_STEPS) {
			const caps = this.rows.get(step)!.querySelector<HTMLElement>('.hud-teach-keys')!;
			const sig = keys[step].map(capId).join('\n');
			if (caps.dataset.keys === sig) continue;
			caps.dataset.keys = sig;
			// The step's word is beside each cap, so a glyph needs no name of its own.
			caps.replaceChildren(...keys[step].map((k) => capElement(k)));
		}
	}

	/** The device the caps on show were drawn for. */
	get device(): string | undefined {
		return this.root.dataset.device;
	}

	/**
	 * Step aside for the heir's note, which shares the column and is read once (#379), and for a
	 * speaker's bubble, which has nowhere else to go on a small screen (#395). The panel under a note
	 * pushes it up over the hearts and coins. Whatever is up, or shown meanwhile, waits out of sight
	 * with its time untouched and comes back when the note or the bubble has gone.
	 */
	set held(on: boolean) {
		if (this.yielding === on) return;
		this.yielding = on;
		this.root.hidden = on || this.mode === 'none';
	}

	get held(): boolean {
		return this.yielding;
	}

	/**
	 * Tick a step off. Once all four are done the panel lingers briefly, then goes. Nothing is ticked out of sight,
	 * but for `starting`: what the heir was doing as the panel stepped aside, such as the Use that got someone talking (#395),
	 * and while it steps aside only for a place line, which leaves the heir playing and the panel coming back (#538).
	 */
	mark(step: TeachStep, starting = false): void {
		if ((this.yielding && !starting && !this.countsWhileHeld) || this.mode !== 'controls' || this.done.has(step)) return;
		this.done.add(step);
		this.rows.get(step)!.dataset.done = 'true';
		if (this.done.size === TEACH_STEPS.length) this.left = Math.min(this.left, TEACH_DONE_SECONDS);
	}

	/**
	 * One line on how to cast the spell just found. Replaces the controls if they are still up.
	 * `parts` is the line in reading order: its words, and on touch the Cast button's glyph among them, named `name`.
	 */
	showCast(parts: (string | Cap)[], device: TeachDevice, name: string): void {
		this.lendDash();
		this.mode = 'cast';
		this.left = CAST_SECONDS;
		this.root.dataset.mode = 'cast';
		delete this.castRow.dataset.done;
		this.setCast(parts, device, name);
		this.root.hidden = this.yielding;
	}

	/** Redraw the Cast line for another device, with its time untouched. */
	setCast(parts: (string | Cap)[], device: TeachDevice, name: string): void {
		this.root.dataset.device = device;
		if (parts.every((part) => typeof part === 'string')) this.castRow.textContent = parts.join('');
		else this.castRow.replaceChildren(...parts.map((part) => (typeof part === 'string' ? part : capElement(part, name))));
	}

	/**
	 * One line on `lesson`, behind the caps that do it (each with its name, for where it is a glyph). Replaces whatever is up.
	 * The tank's has no time limit: nothing else in the game says how to beat one, so it goes when the heir does it or leaves (#611).
	 */
	showLesson(lesson: Lesson, keys: Cap[], device: TeachDevice, text: string, names: string[]): void {
		this.lendDash();
		this.mode = lesson;
		this.left = lesson === 'armour' ? Infinity : DEFLECT_SECONDS;
		// Drawn alike, so hud.css has one look for both.
		this.root.dataset.mode = 'deflect';
		delete this.castRow.dataset.done;
		this.setLesson(keys, device, text, names);
		this.root.hidden = this.yielding;
	}

	/** Redraw the lesson's line for another device, with its time and its tick untouched. */
	setLesson(keys: Cap[], device: TeachDevice, text: string, names: string[]): void {
		this.root.dataset.device = device;
		const caps = document.createElement('span');
		caps.className = 'hud-teach-keys';
		caps.append(...keys.map((k, i) => capElement(k, names[i] ?? names[0])));
		const label = document.createElement('span');
		label.className = 'hud-teach-label';
		label.textContent = text;
		this.castRow.replaceChildren(caps, label);
	}

	/**
	 * The heir did what `lesson` says: tick its line off and let it go. Out of sight it is dropped instead,
	 * so it doesn't come back already struck through (#393).
	 */
	learned(lesson: Lesson): void {
		if (this.mode !== lesson || this.castRow.dataset.done) return;
		if (this.yielding) return this.lineOver();
		this.castRow.dataset.done = 'true';
		this.left = Math.min(this.left, TEACH_DONE_SECONDS);
	}

	/** What `lesson` is about is gone: so is its line. */
	dropLesson(lesson: Lesson): void {
		if (this.mode === lesson) this.lineOver();
	}

	/** The Dash line's place is wanted: it waits, unless it is already struck through. */
	private lendDash(): void {
		if (this.mode === 'dash' && !this.rows.get('dash')!.dataset.done) this.dashWaits = true;
	}

	/** The line up has had its time: the Dash line comes back if one waits, else the panel goes. */
	lineOver(): void {
		if (!this.dashWaits) return this.hide();
		this.dashWaits = false;
		this.mode = 'dash';
		this.left = Infinity;
		this.root.dataset.mode = 'dash';
		this.root.hidden = this.yielding;
	}

	/** The Dash line was for an heir who is gone: it goes, or no longer waits. */
	dropDash(): void {
		this.dashWaits = false;
		if (this.mode === 'dash') this.hide();
	}

	/** Put the panel away, with anything that waits: the heir fell, or a new one started. */
	hide(): void {
		this.dashWaits = false;
		this.mode = 'none';
		this.left = 0;
		this.root.hidden = true;
	}

	/** Count down in real seconds while play runs and the panel can be seen. */
	update(realDt: number): void {
		if (this.mode === 'none' || this.yielding) return;
		this.left -= realDt;
		if (this.left <= 0) this.lineOver();
	}

	/** Real seconds the panel has left, for tests. */
	get secondsLeft(): number {
		return this.left;
	}

	/** Steps ticked off, for tests. */
	get tried(): TeachStep[] {
		return TEACH_STEPS.filter((s) => this.done.has(s));
	}

	get text(): string | null {
		if (this.root.hidden) return null;
		if (this.mode === 'cast') return [...this.castRow.childNodes].map((node) => (node instanceof Element ? capText(node) : node.textContent)).join('');
		if (isLesson(this.mode)) return rowText(this.castRow);
		if (this.mode === 'dash') return rowText(this.rows.get('dash')!);
		return [...this.rows.values()].map(rowText).join(', ');
	}
}
