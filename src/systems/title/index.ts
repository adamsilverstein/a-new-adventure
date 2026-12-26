import logoUrl from '@art/ui/logo.png';
import { weaveInterface } from '@art/ui/stitch';
import type { GameContext, GameSystem } from '@core/context';
import { KingdomReset } from '@core/reset';
import { t } from '@core/strings';
import { deedsLine, eraseLine, hasStory, procession, titleKey } from './model';
import { registerTitleStrings } from './strings';
import './title.css';

/** The painting's stitches are 2 CSS px, up to this many across. */
const MOST_PIXELS = 640;

interface Painting {
	draw(realDt: number): void;
	dispose(): void;
}

/**
 * title/ (#580): the title screen. The family walks a ridge towards the castle, one more of them for every
 * generation, until the player presses start. generation/ holds the first run, and core the simulation, until
 * `title:closed`. With `options.title` off (?skipIntro=1) it does nothing.
 */
export function createTitleSystem(): GameSystem {
	let ctx: GameContext;
	let root: HTMLElement | null = null;
	let painting: Painting | null = null;
	/** The menu, the turn card or the newer-save notice is over the title. */
	let covered = false;
	/** Start was pressed: the title goes at the next frame, once that press has been counted and dropped. */
	let starting = false;
	let reset: KingdomReset;
	let ask: () => void = () => {};
	let keep: () => void = () => {};
	let padBefore: boolean[] | null = null;
	let stickBefore = 0;
	const cleanups: (() => void)[] = [];

	const buttons = () => [...(root?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter((b) => !b.closest('[hidden]'));

	function step(by: 1 | -1): void {
		const list = buttons();
		const at = list.indexOf(document.activeElement as HTMLButtonElement);
		const next = list[at < 0 ? 0 : (at + by + list.length) % list.length];
		if (!next || next === document.activeElement) return;
		next.focus();
		ctx.bus.emit('fx:sound', { cue: 'ui-move' });
	}

	function button(id: string, label: string, onClick: () => void, className = 'ui-button'): HTMLButtonElement {
		const b = document.createElement('button');
		b.type = 'button';
		b.id = id;
		b.className = className;
		b.textContent = label;
		b.addEventListener('click', onClick);
		return b;
	}

	function build(): HTMLElement {
		const save = ctx.kingdom.get();
		const story = hasStory(save);
		const main = document.createElement('main');
		main.className = 'title';
		main.id = 'title-screen';
		main.setAttribute('aria-labelledby', 'title-name');
		const name = document.createElement('h1');
		name.id = 'title-name';
		const logo = document.createElement('img');
		logo.src = logoUrl;
		logo.alt = t('title.name');
		logo.draggable = false;
		name.append(logo);

		const start = button('title-start', t(story ? 'title.continue' : 'title.begin', { heir: save.heir.name }), () => (starting = true), 'ui-button ui-button-main');
		const settings = button('title-settings', t('title.settings'), () => ctx.bus.emit('menu:request', { tab: 'settings' }));
		const actions = document.createElement('div');
		actions.className = 'title-actions';
		actions.append(start, settings);

		const band = document.createElement('div');
		band.className = 'title-band ui-cloth';
		band.append(actions);
		main.append(name, band);
		if (!story) return main;

		const fresh = button('title-new', t('title.new'), () => ask());
		actions.append(fresh);
		const facts = document.createElement('p');
		facts.className = 'title-facts';
		const generation = document.createElement('strong');
		generation.textContent = t('title.generation', { generation: save.generation });
		facts.append(generation);
		const deeds = deedsLine(save);
		if (deeds) facts.append(document.createElement('br'), deeds);

		// Asked in the band itself, in place of the buttons. Keep is first and has the focus.
		const question = document.createElement('div');
		question.className = 'title-question';
		question.id = 'title-question';
		question.hidden = true;
		question.setAttribute('role', 'group');
		question.setAttribute('aria-labelledby', 'title-question-ask');
		question.setAttribute('aria-describedby', 'title-question-loss');
		const asking = document.createElement('p');
		const heading = document.createElement('strong');
		heading.id = 'title-question-ask';
		heading.textContent = t('title.erase.question');
		const loss = document.createElement('span');
		loss.id = 'title-question-loss';
		loss.textContent = eraseLine(save);
		asking.append(heading, ' ', loss);
		const answers = document.createElement('div');
		answers.className = 'title-actions';
		const stay = button('title-keep', t('title.erase.keep'), () => keep(), 'ui-button ui-button-main');
		answers.append(stay, button('title-erase', t('title.erase.confirm'), () => void reset.confirm(), 'ui-button title-danger'));
		question.append(asking, answers);
		band.append(facts, question);

		const show = (asked: boolean) => {
			question.hidden = !asked;
			actions.hidden = asked;
			facts.hidden = asked;
			(asked ? stay : fresh).focus();
		};
		ask = () => {
			reset.request();
			show(true);
		};
		keep = () => {
			if (reset.state !== 'confirming') return;
			reset.cancel();
			show(false);
		};
		return main;
	}

	/** The painted scene, in its own chunk with the set pieces' look. Until it comes, or without it, title.css paints a dusk sky. */
	async function paint(): Promise<void> {
		const { renderer } = ctx;
		if (!renderer) return;
		const [look, { buildTitleStage, MAX_WALKERS }] = await Promise.all([import('@art/look/index'), import('./scene')]);
		if (!root) return;
		const stage = buildTitleStage(procession(ctx.kingdom.get(), MAX_WALKERS));
		const pixels = new look.PixelLook(renderer, { ...look.LOOKS.painted });
		const band = root.querySelector<HTMLElement>('.title-band')!;
		const still = window.matchMedia('(prefers-reduced-motion: reduce)');
		let fitted = '';
		const fit = () => {
			const { innerWidth: w, innerHeight: h } = window;
			const covered = band.offsetHeight;
			const key = `${w}x${h}-${covered}`;
			if (key === fitted) return;
			fitted = key;
			pixels.settings.width = Math.min(MOST_PIXELS, Math.round(w / 2));
			stage.fit(w, h, covered);
		};
		painting = {
			draw(realDt) {
				fit();
				if (!still.matches) stage.update(Math.min(realDt, 0.1));
				pixels.render(stage.scene, stage.camera);
			},
			dispose() {
				stage.dispose();
				pixels.dispose();
			},
		};
	}

	function close(): void {
		if (!root) return;
		root.remove();
		root = null;
		delete document.documentElement.dataset.title;
		painting?.dispose();
		painting = null;
		for (const fn of cleanups.splice(0)) fn();
		// The press that started the game is not the heir's first move.
		ctx.input.endStep();
		ctx.bus.emit('title:closed', {});
	}

	function onKey(e: KeyboardEvent): void {
		// A held Enter presses its button once. The browser would click it again at every repeat, here and in the menu over the title.
		if (e.repeat && (e.key === 'Enter' || e.key === ' ') && document.activeElement instanceof HTMLButtonElement) e.preventDefault();
		if (covered || starting || !root) return;
		delete root.dataset.input;
		const on = document.activeElement;
		const act = titleKey(e, { button: on instanceof HTMLButtonElement && root.contains(on), asking: reset.state === 'confirming' });
		if (!act) return;
		e.preventDefault();
		if (act === 'start') starting = true;
		else if (act === 'back') keep();
		else step(act === 'next' ? 1 : -1);
	}

	/** A pad sends no events: the d-pad and stick move between the buttons, A presses one, B steps back, any other button starts. */
	function pollPad(): void {
		const pad = navigator.getGamepads?.().find((p) => p?.connected);
		if (!pad) return void (padBefore = null);
		const now = pad.buttons.map((b) => b.pressed);
		const stick = Math.abs(pad.axes[0] ?? 0) > 0.5 ? Math.sign(pad.axes[0]!) : 0;
		const pressed = (i: number) => !!now[i] && !!padBefore && !padBefore[i];
		// A button held as the title came up, or as the menu closed, must be let go first.
		if (padBefore && !covered && root) {
			const right = pressed(15) || pressed(13) || (stick > 0 && stickBefore <= 0);
			const left = pressed(14) || pressed(12) || (stick < 0 && stickBefore >= 0);
			const any = now.findIndex((_, i) => pressed(i) && (i < 12 || i > 15));
			if (right || left || any >= 0) root.dataset.input = 'pad';
			if (right || left) step(right ? 1 : -1);
			else if (any === 0) (buttons().find((b) => b === document.activeElement) ?? buttons()[0])?.click();
			else if (any === 1) keep();
			else if (any > 1 && reset.state !== 'confirming') starting = true;
		}
		padBefore = now;
		stickBefore = stick;
	}

	return {
		id: 'title',
		init(c) {
			ctx = c;
			registerTitleStrings();
			weaveInterface();
			c.debug.expose('title', () => ({ shown: root !== null, painted: painting !== null, asking: root !== null && reset.state === 'confirming' }));
			if (!c.options.title) return;
			reset = new KingdomReset(c.kingdom, () => location.reload());
			document.documentElement.dataset.title = 'true';
			c.bus.on('game:paused', () => (covered = true));
			c.bus.on('game:resumed', () => (covered = false));
			c.bus.on('game:ready', () => {
				root = build();
				c.overlay.append(root);
				root.querySelector<HTMLElement>('#title-start')!.focus({ preventScroll: true });
				window.addEventListener('keydown', onKey);
				cleanups.push(() => window.removeEventListener('keydown', onKey));
				paint().catch((error: unknown) => console.warn('Painted title unavailable:', error));
			});
		},
		frame() {
			if (!root) return;
			pollPad();
			if (starting && !covered) close();
		},
		draw(realDt) {
			if (!root || !painting) return false;
			painting.draw(realDt);
			root.dataset.painted = 'true';
			return true;
		},
		dispose() {
			root?.remove();
			root = null;
			painting?.dispose();
			for (const fn of cleanups) fn();
			delete document.documentElement.dataset.title;
		},
	};
}
