import type { GiftTier } from '@core/kingdom';
import { t } from '@core/strings';
import './home.css';

/** The question takes no answer this soon after it appears, so a press already on its way can't choose. */
export const HOME_ARM_MS = 500;
/** When each of the scene's three lines comes, as a share of the scene. */
const LINES_AT = [0.03, 0.34, 0.66] as const;

const PAD = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 } as const;
const STICK = 0.5;

/** The question at the door and the scene's words. The picture is core/setpiece.ts's. */
export interface HomeView {
	ask(gift: { tier: GiftTier; nearly: boolean }): void;
	fire(lines: readonly string[]): void;
	/** Where the scene is, 0 to 1. */
	fireAt(share: number): void;
	close(): void;
	poll(realDt: number): void;
	dispose(): void;
}

export function createHomeView(overlay: HTMLElement, answer: (stay: boolean) => void): HomeView {
	const now = () => performance.now();
	const dialog = document.createElement('dialog');
	dialog.id = 'home-ask';
	dialog.className = 'home-ask';
	dialog.setAttribute('aria-labelledby', 'home-ask-title');
	dialog.setAttribute('aria-describedby', 'home-ask-body home-ask-gift');
	const line = (tag: 'h2' | 'p', id: string) => Object.assign(document.createElement(tag), { id });
	const title = line('h2', 'home-ask-title');
	const body = line('p', 'home-ask-body');
	const gift = line('p', 'home-ask-gift');
	const button = (id: string) => Object.assign(document.createElement('button'), { id, type: 'button' });
	const go = button('home-go');
	const stay = button('home-stay');
	const row = document.createElement('div');
	row.className = 'home-ask-row';
	row.append(go, stay);
	dialog.append(title, body, gift, row);

	const scene = document.createElement('div');
	scene.className = 'home-fire';
	scene.hidden = true;
	const caption = document.createElement('p');
	caption.className = 'home-fire-line';
	caption.setAttribute('role', 'status');
	scene.append(caption);
	overlay.append(dialog, scene);

	let armedAt = Infinity;
	let lines: readonly string[] = [];
	/** Pad controls down at the last poll. All true at first, so what is held as the question appears doesn't count. */
	let padWas = { a: true, b: true, turn: true };

	const choose = (staying: boolean) => {
		if (!dialog.open || now() < armedAt) return;
		answer(staying);
	};
	go.addEventListener('click', () => choose(false));
	stay.addEventListener('click', () => choose(true));
	// Esc is "one more room": leaving the question is never the ending.
	dialog.addEventListener('cancel', (e) => {
		e.preventDefault();
		choose(false);
	});
	/** Another dialog (the pause menu, a notice) has opened over the question. */
	const covered = () => document.querySelector('dialog[open]:not(#home-ask)') !== null;
	const onKey = (e: KeyboardEvent) => {
		if (!dialog.open || covered()) return;
		// The game reads keys from the window: what is pressed now is for the question alone, wherever the focus is.
		e.stopPropagation();
		if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
			e.preventDefault();
			swap();
		}
		// A held key repeats: only a fresh press may answer.
		if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
	};
	window.addEventListener('keydown', onKey, true);
	const swap = () => (document.activeElement === go ? stay : go).focus();

	return {
		ask({ tier, nearly }) {
			title.textContent = t('home.ask.title');
			body.textContent = t('home.ask.body');
			gift.textContent = [t(`home.ask.gift.${tier}`), ...(nearly ? [t('home.ask.nearly')] : [])].join(' ');
			go.textContent = t('home.ask.go');
			stay.textContent = t('home.ask.stay');
			padWas = { a: true, b: true, turn: true };
			dialog.showModal();
			go.focus();
			armedAt = now() + HOME_ARM_MS;
		},
		fire(next) {
			lines = next;
			caption.textContent = '';
			scene.hidden = false;
			overlay.dataset.scene = 'hearth';
		},
		fireAt(share) {
			const text = lines[LINES_AT.filter((at) => share >= at).length - 1] ?? '';
			if (caption.textContent === text) return;
			caption.textContent = text;
			// Each line fades in afresh.
			caption.style.animation = 'none';
			void caption.offsetWidth;
			caption.style.animation = '';
		},
		close() {
			armedAt = Infinity;
			if (dialog.open) dialog.close();
			scene.hidden = true;
			delete overlay.dataset.scene;
		},
		poll() {
			if (!dialog.open) return;
			const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
			const pad = [...pads].find((p) => p?.connected);
			if (!pad) return;
			const down = (i: number) => pad.buttons[i]?.pressed ?? false;
			const is = { a: down(PAD.a), b: down(PAD.b), turn: down(PAD.up) || down(PAD.down) || down(PAD.left) || down(PAD.right) || Math.abs(pad.axes[0] ?? 0) > STICK || Math.abs(pad.axes[1] ?? 0) > STICK };
			const was = padWas;
			padWas = is;
			// Another dialog on top (the pause menu) has the pad: see it, but don't answer.
			if (covered()) return;
			if (is.turn && !was.turn) swap();
			else if (is.b && !was.b) choose(false);
			else if (is.a && !was.a) choose(document.activeElement === stay);
		},
		dispose() {
			window.removeEventListener('keydown', onKey, true);
			dialog.remove();
			scene.remove();
			delete overlay.dataset.scene;
		},
	};
}
