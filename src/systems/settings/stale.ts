import { t } from '@core/strings';

/** The button ignores presses this soon after the notice appears, so a key or click already on its way can't reach it. */
export const STALE_ARM_MS = 500;

/**
 * The notice an old tab shows once another tab has stored a newer save of its kingdom (#406): what
 * happened, and one button that loads the newer save. A modal dialog, so the game behind it takes no
 * keys or clicks, and there is no way out of it but the button.
 */
export class StaleNotice {
	readonly root = document.createElement('dialog');
	private readonly button = document.createElement('button');
	private armedAt = Infinity;
	/** The pad's A was down at the last poll. It starts true, so a press held as the notice appears doesn't count. */
	private padWasDown = true;

	constructor(
		private readonly load: () => void,
		private readonly now: () => number = () => performance.now(),
	) {
		const title = Object.assign(document.createElement('h2'), { id: 'stale-title', textContent: t('settings.stale.title') });
		const body = Object.assign(document.createElement('p'), { id: 'stale-body', textContent: t('settings.stale.body') });
		Object.assign(this.button, { id: 'stale-load', type: 'button', className: 'ana-primary', textContent: t('settings.stale.load') });
		this.root.id = 'stale-notice';
		this.root.className = 'ana-notice';
		this.root.setAttribute('role', 'alertdialog');
		this.root.setAttribute('aria-labelledby', title.id);
		this.root.setAttribute('aria-describedby', body.id);
		this.root.append(title, body, this.button);
		this.button.addEventListener('click', () => this.press());
		// Esc closes a modal dialog by default.
		this.root.addEventListener('cancel', (e) => e.preventDefault());
		this.root.addEventListener('close', () => this.root.showModal());
	}

	get shown(): boolean {
		return this.root.open;
	}

	show(): void {
		if (this.shown) return;
		this.root.showModal();
		this.button.focus();
		this.armedAt = this.now() + STALE_ARM_MS;
	}

	/**
	 * Call each frame while shown with whether the pad's A is down: a fresh press of it is the button.
	 * `live` false (the notice is covered) reads no press, whatever `down` says.
	 */
	pollPad(down: boolean, live = true): void {
		const pressed = live && down && !this.padWasDown;
		this.padWasDown = down;
		if (pressed) {
			this.root.dataset.input = 'pad';
			this.press();
		}
	}

	private press(): void {
		if (this.now() < this.armedAt) return;
		this.armedAt = Infinity;
		this.button.disabled = true;
		this.load();
	}
}
