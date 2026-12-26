import { ICONS, pixelIcon } from '@art/ui/icons';
import type { HeirGift } from '@core/kingdom';

/**
 * The shield an heir was given (#589): one mark for each blow it was made to turn, under the hearts it saves.
 * A turned blow leaves its mark as an empty outline for the rest of that life, so what is lost reads without colour.
 */
export class ShieldPips {
	readonly root = document.createElement('div');
	private drawn = '';
	private blocked = false;

	constructor() {
		this.root.className = 'hud-shield';
		this.root.setAttribute('role', 'img');
		this.root.hidden = true;
	}

	/** A blow was just turned: the next change in the count is a loss to show, and not another heir's shield. */
	block(): void {
		this.blocked = true;
	}

	update(gift: Pick<HeirGift, 'tier' | 'left'> | null | undefined, label: (left: number) => string): void {
		const tier = gift?.tier ?? 0;
		const left = gift?.left ?? 0;
		const key = `${left}|${tier}`;
		if (key === this.drawn) return;
		const lost = this.blocked ? left : -1;
		this.blocked = false;
		this.drawn = key;
		this.root.hidden = tier === 0;
		this.root.innerHTML = Array.from({ length: tier }, (_, i) => {
			const full = i < left ? pixelIcon(ICONS.shield, 'hud-shield-full') : i === lost ? pixelIcon(ICONS.shield, 'hud-shield-full hud-shield-split') : '';
			return `<span class="hud-shield-pip" data-left="${i < left}">${pixelIcon(ICONS.shieldSpent, 'hud-shield-spent')}${full}</span>`;
		}).join('');
		this.root.setAttribute('aria-label', label(left));
		this.root.querySelector('.hud-shield-split')?.addEventListener('animationend', (e) => (e.currentTarget as Element).remove());
	}
}
