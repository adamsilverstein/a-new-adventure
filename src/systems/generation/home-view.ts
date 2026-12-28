import { weaveInterface } from '@art/ui/stitch';
import type { GiftTier } from '@core/kingdom';
import { t } from '@core/strings';
import './home.css';

/** The question takes no answer this soon after it appears, so a press already on its way can't choose. */
export const HOME_ARM_MS = 500;
/** The most of the picture's height its words may take, so that at large text on a phone they stay off the faces. */
const WORDS_MAX = 0.55;
/** When each of the scene's three lines comes, as a share of the scene. */
const LINES_AT = [0.03, 0.34, 0.66] as const;

const PAD = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 } as const;
const STICK = 0.5;

/** The question at the door and the scene's words. The picture is core/setpiece.ts's. */
export interface HomeView {
	ask(gift: { tier: GiftTier; nearly: boolean }): void;
	/** Show the scene. `lines` come in turn, each `at` its share of the scene or its second: whatever `fireAt` is told in. */
	fire(lines: readonly string[], at?: readonly number[]): void;
	fireAt(now: number): void;
	close(): void;
	poll(realDt: number): void;
	dispose(): void;
}

export function createHomeView(overlay: HTMLElement, answer: (stay: boolean) => void): HomeView {
	weaveInterface();
	const now = () => performance.now();
	const dialog = document.createElement('dialog');
	dialog.id = 'home-ask';
	dialog.className = 'home-ask ui-cloth';
	dialog.setAttribute('aria-labelledby', 'home-ask-title');
	dialog.setAttribute('aria-describedby', 'home-ask-body home-ask-gift');
	const line = (tag: 'h2' | 'p', id: string) => Object.assign(document.createElement(tag), { id });
	const title = line('h2', 'home-ask-title');
	const body = line('p', 'home-ask-body');
	const gift = line('p', 'home-ask-gift');
	const button = (id: string) => Object.assign(document.createElement('button'), { id, type: 'button', className: 'ui-button' });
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
	/** The question is up and unanswered, whatever has become of its dialog. */
	let unanswered = false;
	/** Another dialog was on top: the pad press that closed it must be let go before the pad can answer here. */
	let wasCovered = false;
	let lines: readonly string[] = [];
	let linesAt: readonly number[] = LINES_AT;
	/** Pad controls down at the last poll. All true at first, so what is held as the question appears doesn't count. */
	let padWas = { a: true, b: true, side: true, up: true, down: true };

	const choose = (staying: boolean) => {
		if (!dialog.open || now() < armedAt) return;
		answer(staying);
	};
	const markMore = () => dialog.toggleAttribute('data-more', dialog.scrollTop + dialog.clientHeight < dialog.scrollHeight - 4);
	dialog.addEventListener('scroll', markMore);
	go.addEventListener('click', () => choose(false));
	stay.addEventListener('click', () => choose(true));
	// Esc is "one more room": leaving the question is never the ending.
	dialog.addEventListener('cancel', (e) => {
		e.preventDefault();
		choose(false);
	});
	// The browser may close a dialog on Esc without asking: on a second press, or on a page nothing has touched yet.
	dialog.addEventListener('close', () => {
		if (unanswered && !dialog.open) answer(false);
	});
	/** Another dialog (the pause menu, a notice) has opened over the question. */
	const covered = () => document.querySelector('dialog[open]:not(#home-ask)') !== null;
	const onKey = (e: KeyboardEvent) => {
		if (!dialog.open || covered()) return;
		// The game reads keys from the window: what is pressed now is for the question alone, wherever the focus is.
		e.stopPropagation();
		if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
			e.preventDefault();
			if (e.key === 'ArrowUp' || e.key === 'ArrowDown') turnOrRead(e.key === 'ArrowUp' ? -1 : 1);
			else swap();
		}
		// A held key repeats: only a fresh press may answer.
		if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
	};
	window.addEventListener('keydown', onKey, true);
	const swap = () => (document.activeElement === go ? stay : go).focus({ preventScroll: true });
	/** At large text on a small screen the words are longer than the window: up and down read them. Else they change the answer. */
	const turnOrRead = (way: 1 | -1) => {
		if (dialog.scrollHeight > dialog.clientHeight + 1) dialog.scrollBy({ top: way * dialog.clientHeight * 0.3 });
		else swap();
	};

	return {
		ask({ tier, nearly }) {
			title.textContent = t('home.ask.title');
			body.textContent = t('home.ask.body');
			gift.textContent = [t(`home.ask.gift.${tier}`), ...(nearly ? [t('home.ask.nearly')] : [])].join(' ');
			go.textContent = t('home.ask.go');
			stay.textContent = t('home.ask.stay');
			padWas = { a: true, b: true, side: true, up: true, down: true };
			wasCovered = false;
			unanswered = true;
			dialog.showModal();
			go.focus({ preventScroll: true });
			dialog.scrollTop = 0;
			markMore();
			armedAt = now() + HOME_ARM_MS;
		},
		fire(next, at = LINES_AT) {
			lines = next;
			linesAt = at;
			caption.textContent = '';
			scene.hidden = false;
			overlay.dataset.scene = 'hearth';
		},
		fireAt(now) {
			const text = lines[linesAt.filter((at) => now >= at).length - 1] ?? '';
			if (caption.textContent === text) return;
			caption.textContent = text;
			for (let size = 1; size > 0.5; size -= 0.1) {
				caption.style.fontSize = size === 1 ? '' : `${1.4 * size}em`;
				if (caption.offsetHeight <= scene.clientHeight * WORDS_MAX) break;
			}
			// Each line fades in afresh.
			caption.style.animation = 'none';
			void caption.offsetWidth;
			caption.style.animation = '';
		},
		close() {
			armedAt = Infinity;
			unanswered = false;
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
			const [x = 0, y = 0] = pad.axes;
			const is = { a: down(PAD.a), b: down(PAD.b), side: down(PAD.left) || down(PAD.right) || Math.abs(x) > STICK, up: down(PAD.up) || y < -STICK, down: down(PAD.down) || y > STICK };
			const was = padWas;
			padWas = is;
			// Another dialog on top (the pause menu) has the pad, and keeps it until the press that closed it is over.
			if (covered()) return void (wasCovered = true);
			if (wasCovered && Object.values(is).some(Boolean)) return;
			wasCovered = false;
			if (is.side && !was.side) swap();
			else if (is.up && !was.up) turnOrRead(-1);
			else if (is.down && !was.down) turnOrRead(1);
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
