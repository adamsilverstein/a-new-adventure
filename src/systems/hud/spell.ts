import { cooldownLeft } from './model';

/** Glyph per spell id; anything else gets a spark. */
const GLYPHS: Record<string, string> = {
	ember: 'M12 2c.8 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-4.2 2.8-5.4-.1 2 .8 3.3 2 3.7C11 8.4 11 5.3 12 2z',
};
const SPARK = 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z';
/** Ring circumference is normalised with pathLength=1, so the dash offset is the share drained. */
const RING = '<svg class="hud-spell-ring" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="hud-spell-track" cx="20" cy="20" r="18" pathLength="1"/><circle class="hud-spell-arc" cx="20" cy="20" r="18" pathLength="1"/></svg>';

export type SpellState = 'none' | 'ready' | 'cooling';

/**
 * The spell glyph (#73): bottom right, with the Cast key. After a cast the
 * glyph shrinks and dims and a ring refills round it until it can fire
 * again, then it pops. A refused cast shakes it. Reads by size and shape,
 * not colour.
 */
export class SpellSlot {
	readonly root = document.createElement('div');
	private readonly glyph: SVGPathElement;
	private readonly key: HTMLElement;
	private spellId: string | null = null;
	private endsAt = 0;
	private duration = 0;
	state: SpellState = 'none';
	/** Share of the cooldown left, 0 when ready. */
	left = 0;

	constructor() {
		this.root.className = 'hud-spell';
		this.root.setAttribute('role', 'img');
		this.root.hidden = true;
		this.root.innerHTML = `${RING}<svg class="hud-spell-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path/></svg><kbd class="hud-spell-key"></kbd>`;
		this.glyph = this.root.querySelector('.hud-spell-glyph path') as SVGPathElement;
		this.key = this.root.querySelector('.hud-spell-key') as HTMLElement;
	}

	/** The heir's spell from `magic:changed`, or null without one. */
	setSpell(id: string | null, label: string): void {
		if (id === this.spellId) return;
		this.spellId = id;
		this.root.hidden = id === null;
		if (id === null) {
			this.state = 'none';
			return;
		}
		this.root.dataset.spell = id;
		this.glyph.setAttribute('d', GLYPHS[id] ?? SPARK);
		this.root.setAttribute('aria-label', label);
		if (this.state === 'none') this.setState('ready');
	}

	setKey(glyph: string, device: string): void {
		if (this.key.textContent !== glyph) this.key.textContent = glyph;
		this.key.dataset.device = device;
	}

	/** A cast fired at game time `now`. */
	cast(now: number, cooldownMs: number, id: string, label: string): void {
		this.setSpell(id, label);
		this.duration = cooldownMs / 1000;
		this.endsAt = now + this.duration;
		this.setState('cooling');
	}

	/** A new heir starts with the spell ready. */
	reset(): void {
		if (this.state === 'cooling') this.setState('ready');
	}

	/** A Cast press magic/ refused. */
	refused(): void {
		if (this.state === 'none') return;
		this.root.classList.remove('hud-refused');
		void this.root.offsetWidth;
		this.root.classList.add('hud-refused');
	}

	/** Returns true on the frame the spell comes back. */
	update(now: number): boolean {
		if (this.state !== 'cooling') return false;
		this.left = cooldownLeft(now, this.endsAt, this.duration);
		this.root.style.setProperty('--left', this.left.toFixed(3));
		if (this.left > 0) return false;
		this.setState('ready');
		this.root.classList.remove('hud-ready');
		void this.root.offsetWidth;
		this.root.classList.add('hud-ready');
		return true;
	}

	private setState(state: SpellState): void {
		this.state = state;
		this.root.dataset.state = state;
		if (state === 'ready') {
			this.left = 0;
			this.root.style.setProperty('--left', '0');
		}
	}
}
