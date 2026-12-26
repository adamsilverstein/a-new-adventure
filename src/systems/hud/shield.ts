/** A round shield with its boss. */
const SHIELD = 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 6.3a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z';
/** The same, split in two. */
const SPLIT = 'M10.6 2.6a9.5 9.5 0 0 0-1.2 18.5l2.2-6-2.6-3.4 2.6-3.2zM13.6 2.7a9.5 9.5 0 0 1 .2 18.6l-1-6.1 2.4-3.4-2.7-3.2z';

/**
 * The shield an heir was given (#589): one mark for each blow it can still turn, under the hearts it saves.
 * A turned blow shows as a split shield for a moment before it goes, so the count reads without colour.
 */
export class ShieldPips {
	readonly root = document.createElement('div');
	private left = 0;
	private blocked = false;

	constructor() {
		this.root.className = 'hud-shield';
		this.root.setAttribute('role', 'img');
		this.root.hidden = true;
	}

	/** A blow was just turned: the next change in the count is a split, and not another heir's shield. */
	block(): void {
		this.blocked = true;
	}

	update(left: number, label: (left: number) => string): void {
		if (left === this.left) return;
		const lost = this.blocked;
		this.blocked = false;
		this.left = left;
		const mark = (path: string, cls = '') => `<svg class="hud-shield-pip${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
		this.root.innerHTML = mark(SHIELD).repeat(left) + (lost ? mark(SPLIT, ' hud-shield-split') : '');
		this.root.hidden = left === 0 && !lost;
		this.root.setAttribute('aria-label', label(left));
		this.root.querySelector('.hud-shield-split')?.addEventListener('animationend', (e) => {
			(e.currentTarget as Element).remove();
			this.root.hidden = this.left === 0;
		});
	}
}
