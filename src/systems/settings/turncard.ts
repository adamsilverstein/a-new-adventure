import { t } from '@core/strings';
import './turncard.css';

/** An upright phone, faint and dashed, an arrow, and the phone on its side: shapes, not colour, tell the two apart. */
const PICTURE = `<svg class="ana-turn-picture" viewBox="0 0 120 80" aria-hidden="true" focusable="false">
<rect class="ana-turn-from" x="10" y="8" width="36" height="64" rx="6"/>
<path class="ana-turn-arrow" d="M54 16c18-4 32 2 36 16M82 24l8 8 7-9"/>
<rect class="ana-turn-to" x="52" y="38" width="64" height="36" rx="6"/>
<circle class="ana-turn-dot" cx="108" cy="56" r="2.5"/>
</svg>`;

/**
 * The card a phone or tablet shows while it is held upright (#428): a picture of a phone turning and one
 * line. A modal dialog over the whole page, so nothing under it takes a finger or a key, and a screen
 * reader hears its line as it opens. Nothing in it can be pressed: turning the device is the only way out.
 */
export class TurnCard {
	readonly root = document.createElement('dialog');
	private up = false;

	constructor() {
		const line = Object.assign(document.createElement('p'), { id: 'turn-line', className: 'ana-turn-line', textContent: t('settings.turn.line') });
		this.root.id = 'turn-card';
		this.root.className = 'ana-turn';
		this.root.setAttribute('role', 'alertdialog');
		this.root.setAttribute('aria-labelledby', line.id);
		// Nothing inside takes focus, so the dialog does.
		this.root.tabIndex = -1;
		this.root.innerHTML = PICTURE;
		this.root.append(line);
		// Esc closes a modal dialog by default.
		this.root.addEventListener('cancel', (e) => e.preventDefault());
		this.root.addEventListener('close', () => {
			// Not on a dialog `raise` has already opened again: older engines throw.
			if (this.up && !this.root.open) this.root.showModal();
		});
	}

	get shown(): boolean {
		return this.up;
	}

	show(): void {
		if (this.up) return;
		this.up = true;
		if (!this.root.open) this.root.showModal();
	}

	/** Closing gives focus back to what had it: the menu's or the notice's button, when one is under the card. */
	hide(): void {
		if (!this.up) return;
		this.up = false;
		this.root.close();
	}

	/** Puts the card back over a dialog that opened after it (the newer-save notice). */
	raise(): void {
		if (!this.up) return;
		this.hide();
		this.show();
	}
}
