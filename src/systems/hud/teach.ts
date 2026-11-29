import type { Bindings } from '@core/input/bindings';
import type { InputDevice } from '@core/input/input';
import { bindingGlyph, keyboardGlyph } from './model';

/** `touch` shows the keyboard's caps until it has hints of its own (#426). */
export type TeachDevice = InputDevice;
export type TeachStep = 'move' | 'attack' | 'dash' | 'interact';

export const TEACH_STEPS: readonly TeachStep[] = ['move', 'attack', 'dash', 'interact'];

/** Key glyphs for each first-run step on a device, read from the live bindings so remaps show. */
export function teachKeys(bindings: Bindings, device: TeachDevice): Record<TeachStep, string[]> {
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
 * TEACH_SECONDS. The same panel later carries the one-line Cast hint and the
 * deflect hint at the first perched caster (#286).
 */
export class TeachPanel {
	readonly root = document.createElement('div');
	private readonly rows = new Map<TeachStep, HTMLElement>();
	private readonly castRow = document.createElement('p');
	private done = new Set<TeachStep>();
	private left = 0;
	private yielding = false;
	mode: 'none' | 'controls' | 'cast' | 'deflect' = 'none';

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
	showControls(keys: Record<TeachStep, string[]>, device: TeachDevice): void {
		this.mode = 'controls';
		this.done.clear();
		this.left = TEACH_SECONDS;
		this.root.dataset.mode = 'controls';
		for (const row of this.rows.values()) delete row.dataset.done;
		this.setKeys(keys, device);
		this.root.hidden = this.yielding;
	}

	/** Redraw the key caps, e.g. after the player picks up a gamepad. */
	setKeys(keys: Record<TeachStep, string[]>, device: TeachDevice): void {
		this.root.dataset.device = device;
		for (const step of TEACH_STEPS) {
			const caps = this.rows.get(step)!.querySelector<HTMLElement>('.hud-teach-keys')!;
			const sig = keys[step].join('\n');
			if (caps.dataset.keys === sig) continue;
			caps.dataset.keys = sig;
			caps.replaceChildren(
				...keys[step].map((k) => {
					const cap = document.createElement('kbd');
					cap.textContent = k;
					return cap;
				}),
			);
		}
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
	 * but for `starting`: what the heir was doing as the panel stepped aside, such as the Use that got someone talking (#395).
	 */
	mark(step: TeachStep, starting = false): void {
		if ((this.yielding && !starting) || this.mode !== 'controls' || this.done.has(step)) return;
		this.done.add(step);
		this.rows.get(step)!.dataset.done = 'true';
		if (this.done.size === TEACH_STEPS.length) this.left = Math.min(this.left, TEACH_DONE_SECONDS);
	}

	/** One line on how to cast the spell just found. Replaces the controls if they are still up. */
	showCast(text: string): void {
		this.mode = 'cast';
		this.left = CAST_SECONDS;
		this.root.dataset.mode = 'cast';
		delete this.castRow.dataset.done;
		this.castRow.textContent = text;
		this.root.hidden = this.yielding;
	}

	/** One line on sending a bolt back, behind the Attack key caps. Replaces whatever is up. */
	showDeflect(keys: string[], device: TeachDevice, text: string): void {
		this.mode = 'deflect';
		this.left = DEFLECT_SECONDS;
		this.root.dataset.mode = 'deflect';
		this.root.dataset.device = device;
		delete this.castRow.dataset.done;
		const caps = document.createElement('span');
		caps.className = 'hud-teach-keys';
		caps.append(
			...keys.map((k) => {
				const cap = document.createElement('kbd');
				cap.textContent = k;
				return cap;
			}),
		);
		const label = document.createElement('span');
		label.className = 'hud-teach-label';
		label.textContent = text;
		this.castRow.replaceChildren(caps, label);
		this.root.hidden = this.yielding;
	}

	/**
	 * The heir sent a bolt back: tick the deflect line off and let it go. Out of sight it is dropped instead,
	 * so it doesn't come back already struck through (#393).
	 */
	deflected(): void {
		if (this.mode !== 'deflect' || this.castRow.dataset.done) return;
		if (this.yielding) return this.hide();
		this.castRow.dataset.done = 'true';
		this.left = Math.min(this.left, TEACH_DONE_SECONDS);
	}

	hide(): void {
		this.mode = 'none';
		this.left = 0;
		this.root.hidden = true;
	}

	/** Count down in real seconds while play runs and the panel can be seen. */
	update(realDt: number): void {
		if (this.mode === 'none' || this.yielding) return;
		this.left -= realDt;
		if (this.left <= 0) this.hide();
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
		if (this.mode === 'cast') return this.castRow.textContent;
		if (this.mode === 'deflect') return `${[...this.castRow.querySelectorAll('kbd')].map((k) => k.textContent).join(' ')} ${this.castRow.querySelector('.hud-teach-label')!.textContent}`;
		return [...this.rows.values()]
			.map((r) => `${[...r.querySelectorAll('kbd')].map((k) => k.textContent).join(' ')} ${r.querySelector('.hud-teach-label')!.textContent}`)
			.join(', ');
	}
}
