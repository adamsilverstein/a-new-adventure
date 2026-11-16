/** A swept wing: one dash. */
const WING = 'M2 15c5-1 9-4 12-10 1 2 1 4 0 6 3-1 6-3 8-6-1 8-7 14-20 14z';

/**
 * Dash charges (#286): a row of wings under the coins once the family owns
 * the kingfisher feather (two dashes). A ready dash is a solid wing, a spent
 * one a dashed outline, so the row reads without colour. Hidden for the plain
 * single dash, which the heir can feel without a meter.
 */
export class DashPips {
	readonly root = document.createElement('div');
	private drawn = '';
	left = 0;
	max = 0;

	constructor() {
		this.root.className = 'hud-dash';
		this.root.setAttribute('role', 'img');
		this.root.hidden = true;
	}

	/** `charges` from the heir's handle each frame; null with no heir. `label` names the count for screen readers. */
	update(charges: { left: number; max: number } | null, label: (left: number, max: number) => string): void {
		const left = charges?.left ?? 0;
		const max = charges && charges.max > 1 ? charges.max : 0;
		const key = `${left}|${max}`;
		if (key === this.drawn) return;
		const regained = left > this.left && max === this.max;
		this.drawn = key;
		this.left = left;
		this.max = max;
		this.root.hidden = max === 0;
		if (max === 0) return;
		if (this.root.children.length !== max) {
			this.root.innerHTML = Array.from({ length: max }, () => `<svg class="hud-dash-pip" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${WING}"/></svg>`).join('');
		}
		[...this.root.children].forEach((pip, i) => ((pip as SVGElement).dataset.ready = String(i < left)));
		this.root.setAttribute('aria-label', label(left, max));
		if (regained) {
			this.root.classList.remove('hud-gain');
			void this.root.offsetWidth;
			this.root.classList.add('hud-gain');
		}
	}
}
