import type { GameContext, GameSystem } from '@core/context';
import { ACTIONS, DEFAULT_BINDINGS, type Action } from '@core/input/bindings';
import type { Settings } from '@core/settings';
import { t } from '@core/strings';
import { PadNavigator, type PadCommand } from './padnav';
import { bind, labelFor, unbind, type Code, type Device } from './remap';
import { KingdomReset } from './reset';
import { registerSettingsStrings } from './strings';
import './settings.css';

/** Seconds before an unanswered remap capture gives up. */
const CAPTURE_TIMEOUT = 6;

type SliderKey = 'gameSpeed' | 'damageTaken' | 'textScale' | 'screenShake' | 'volume';

interface SliderDef {
	key: SliderKey;
	min: number;
	max: number;
	step: number;
	format(v: number): string;
}

const percent = (v: number) => t('settings.percent', { value: Math.round(v * 100) });

const SLIDERS: Record<SliderKey, SliderDef> = {
	gameSpeed: { key: 'gameSpeed', min: 0.25, max: 1.5, step: 0.05, format: percent },
	damageTaken: { key: 'damageTaken', min: 0, max: 2, step: 0.25, format: (v) => (v === 0 ? t('settings.damageTaken.none') : percent(v)) },
	textScale: { key: 'textScale', min: 0.75, max: 2, step: 0.25, format: percent },
	screenShake: { key: 'screenShake', min: 0.25, max: 2, step: 0.25, format: percent },
	volume: { key: 'volume', min: 0, max: 1, step: 0.05, format: (v) => (v === 0 ? t('settings.off') : percent(v)) },
};

/** Actions a closing press could trigger. Movement is fine to carry through. */
const BUTTON_ACTIONS = ACTIONS.filter((a) => !a.startsWith('move'));

const actionLabel = (a: Action) => t(`action.${a}`);

/**
 * settings/ (#8): the pause menu and accessibility UI. The store lives in core
 * (ctx.settings); this system is UI only. Pausing sets the time scale to 0 so
 * simulation stops while frame() systems (camera, hud) keep drawing.
 */
export function createSettingsSystem(): GameSystem {
	let ctx: GameContext;
	let paused = false;
	/** The menu has closed but a button that closed it (Enter, A, B, Start) is still down. */
	let resuming = false;
	let pauseWasHeld = false;
	let capture: { device: Device; action: Action; elapsed: number; padStart: boolean[] } | null = null;
	/** Shake strength to restore when the toggle goes back on. */
	let lastShake = 1;
	const nav = new PadNavigator();
	const cleanups: (() => void)[] = [];

	const dialog = document.createElement('dialog');
	dialog.id = 'settings-menu';
	dialog.className = 'ana-menu';
	dialog.setAttribute('aria-labelledby', 'settings-title');
	const sliders = new Map<SliderKey, { input: HTMLInputElement; output: HTMLOutputElement }>();
	const toggles = new Map<'colourSafe' | 'rumble' | 'shake', HTMLInputElement>();
	let status: HTMLElement;
	let controls: HTMLElement;
	let shakeRow: HTMLElement;
	let reset: KingdomReset;
	let kingdomSummary: HTMLElement;
	let kingdomAsk: HTMLElement;
	let kingdomConfirm: HTMLElement;

	function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
		const node = Object.assign(document.createElement(tag), props);
		node.append(...children);
		return node;
	}

	function sliderRow(def: SliderDef): HTMLElement {
		const id = `setting-${def.key}`;
		const input = el('input', { type: 'range', id, min: String(def.min), max: String(def.max), step: String(def.step) });
		const output = el('output');
		output.htmlFor.add(id);
		output.id = `${id}-value`;
		input.addEventListener('input', () => {
			const value = Number(input.value);
			ctx.settings.set({ [def.key]: value } as Partial<Settings>);
		});
		sliders.set(def.key, { input, output });
		const label = def.key === 'screenShake' ? t('settings.shakeStrength') : t(`settings.${def.key}`);
		return el('div', { className: 'ana-row' }, el('label', { htmlFor: id }, label), input, output);
	}

	function toggleRow(key: 'colourSafe' | 'rumble' | 'shake', label: string, hint?: string): HTMLElement {
		const id = `setting-${key}`;
		const input = el('input', { type: 'checkbox', id });
		input.setAttribute('role', 'switch');
		input.addEventListener('change', () => {
			if (key === 'shake') ctx.settings.set({ screenShake: input.checked ? lastShake : 0 });
			else ctx.settings.set({ [key]: input.checked } as Partial<Settings>);
		});
		toggles.set(key, input);
		const row = el('div', { className: 'ana-row ana-toggle' }, input, el('label', { htmlFor: id }, label));
		if (hint) {
			const hintEl = el('p', { className: 'ana-hint', id: `${id}-hint` }, hint);
			input.setAttribute('aria-describedby', hintEl.id);
			row.append(hintEl);
		}
		return row;
	}

	function section(title: string, ...rows: HTMLElement[]): HTMLElement {
		return el('fieldset', { className: 'ana-section' }, el('legend', {}, title), ...rows);
	}

	function build(): void {
		const resume = el('button', { type: 'button', className: 'ana-primary', autofocus: true }, t('settings.resume'));
		resume.addEventListener('click', () => close());
		status = el('p', { className: 'ana-status', id: 'settings-status' });
		status.setAttribute('role', 'status');
		controls = el('div', { className: 'ana-controls' });
		shakeRow = sliderRow(SLIDERS.screenShake);
		const resetControls = el('button', { type: 'button' }, t('settings.resetControls'));
		resetControls.addEventListener('click', () => {
			ctx.settings.set({ bindings: structuredClone(DEFAULT_BINDINGS) });
			announce(t('settings.resetDone'));
		});
		const resetAll = el('button', { type: 'button' }, t('settings.resetAll'));
		resetAll.addEventListener('click', () => {
			ctx.settings.reset();
			announce(t('settings.resetDone'));
		});

		dialog.append(
			el('header', { className: 'ana-menu-head' }, el('h2', { id: 'settings-title' }, t('settings.title')), resume),
			el(
				'div',
				{ className: 'ana-menu-body' },
				section(t('settings.assist'), sliderRow(SLIDERS.gameSpeed), sliderRow(SLIDERS.damageTaken)),
				section(
					t('settings.display'),
					sliderRow(SLIDERS.textScale),
					toggleRow('colourSafe', t('settings.colourSafe'), t('settings.colourSafe.hint')),
				),
				section(
					t('settings.feel'),
					toggleRow('shake', t('settings.screenShake')),
					shakeRow,
					toggleRow('rumble', t('settings.rumble')),
					sliderRow(SLIDERS.volume),
				),
				section(t('settings.controls'), controls, el('div', { className: 'ana-buttons' }, resetControls, resetAll)),
				section(t('settings.playtest'), el('div', { className: 'ana-buttons' }, telemetryButton('download', 'menu.exportTelemetry'), telemetryButton('clipboard', 'menu.copyTelemetry'))),
				kingdomSection(),
			),
			el('footer', { className: 'ana-menu-foot' }, status, el('p', { className: 'ana-hint' }, t('settings.padHint'))),
		);
	}

	/**
	 * New kingdom (#18): last in the menu, and a second step inside it. Keep
	 * sits where New kingdom was and takes focus, so a double press keeps.
	 */
	function kingdomSection(): HTMLElement {
		const start = el('button', { type: 'button', id: 'kingdom-new' }, t('settings.kingdom.new'));
		const keep = el('button', { type: 'button', id: 'kingdom-keep' }, t('settings.kingdom.keep'));
		const erase = el('button', { type: 'button', id: 'kingdom-erase', className: 'ana-danger' }, t('settings.kingdom.erase'));
		kingdomSummary = el('p', { className: 'ana-hint', id: 'kingdom-summary' });
		const warning = el('p', { className: 'ana-warning', id: 'kingdom-warning' }, t('settings.kingdom.warning'));
		kingdomAsk = el('div', { className: 'ana-buttons' }, start);
		kingdomConfirm = el('div', { className: 'ana-confirm', id: 'kingdom-confirm', hidden: true }, warning, el('div', { className: 'ana-buttons' }, keep, erase));
		kingdomConfirm.setAttribute('role', 'group');
		kingdomConfirm.setAttribute('aria-labelledby', warning.id);
		start.addEventListener('click', () => {
			reset.request();
			syncKingdom();
			keep.focus();
		});
		keep.addEventListener('click', () => cancelReset(true));
		erase.addEventListener('click', () => {
			if (!reset.confirm()) return;
			announce(t('settings.kingdom.erased'));
			syncKingdom();
		});
		return section(t('settings.kingdom'), kingdomSummary, kingdomAsk, kingdomConfirm);
	}

	function cancelReset(refocus: boolean): void {
		if (reset.state !== 'confirming') return;
		reset.cancel();
		syncKingdom();
		if (refocus) document.getElementById('kingdom-new')?.focus();
	}

	function syncKingdom(): void {
		const save = ctx.kingdom.get();
		kingdomSummary.textContent = t('settings.kingdom.summary', { generation: save.generation, heir: save.heir.name, bank: save.bank });
		kingdomAsk.hidden = reset.state !== 'idle';
		kingdomConfirm.hidden = reset.state !== 'confirming';
	}

	/** telemetry/ owns the data; the menu only asks for it. */
	function telemetryButton(format: 'download' | 'clipboard', label: string): HTMLButtonElement {
		const button = el('button', { type: 'button' }, t(label));
		button.addEventListener('click', () => ctx.bus.emit('telemetry:export', { format }));
		return button;
	}

	function renderControls(): void {
		const bindings = ctx.settings.get().bindings;
		const focusedId = document.activeElement instanceof HTMLElement && controls.contains(document.activeElement) ? document.activeElement.id : null;
		controls.replaceChildren();
		for (const device of ['keyboard', 'gamepad'] as const) {
			const table = el('table', { className: 'ana-bindings' });
			table.append(
				el('caption', {}, t(`settings.${device}`)),
				el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t('settings.action')), el('th', { scope: 'col' }, t('settings.inputs')))),
			);
			const body = el('tbody');
			for (const action of ACTIONS) {
				const cell = el('td');
				const list = bindings[device][action] as Code[];
				for (const code of list) {
					const input = labelFor(device, code);
					const chip = el('button', { type: 'button', className: 'ana-chip', id: `bind-${device}-${action}-${code}` }, input);
					chip.setAttribute('aria-label', t('settings.remove.label', { input, action: actionLabel(action) }));
					chip.setAttribute('aria-disabled', String(list.length <= 1));
					chip.addEventListener('click', () => {
						const next = unbind(ctx.settings.get().bindings, device, action, code);
						if (!next) return announce(t('settings.lastBinding', { action: actionLabel(action) }));
						ctx.settings.set({ bindings: next });
					});
					cell.append(chip);
				}
				const add = el('button', { type: 'button', className: 'ana-add', id: `bind-${device}-${action}-add` }, t('settings.add'));
				add.setAttribute('aria-label', t('settings.add.label', { device: t(`settings.${device}`), action: actionLabel(action) }));
				add.addEventListener('click', () => startCapture(device, action, add));
				cell.append(add);
				body.append(el('tr', {}, el('th', { scope: 'row' }, actionLabel(action)), cell));
			}
			table.append(body);
			controls.append(table);
		}
		if (focusedId) document.getElementById(focusedId)?.focus();
	}

	function sync(): void {
		const s = ctx.settings.get();
		for (const [key, { input, output }] of sliders) {
			const value = s[key];
			input.value = String(value);
			const text = SLIDERS[key].format(value);
			output.textContent = text;
			input.setAttribute('aria-valuetext', text);
			input.style.setProperty('--fill', String((value - SLIDERS[key].min) / (SLIDERS[key].max - SLIDERS[key].min)));
		}
		if (s.screenShake > 0) lastShake = s.screenShake;
		toggles.get('colourSafe')!.checked = s.colourSafe;
		toggles.get('rumble')!.checked = s.rumble;
		toggles.get('shake')!.checked = s.screenShake > 0;
		shakeRow.hidden = s.screenShake === 0;
		syncKingdom();
		renderControls();
	}

	function announce(text: string): void {
		status.textContent = text;
	}

	function startCapture(device: Device, action: Action, button: HTMLElement): void {
		capture = { device, action, elapsed: 0, padStart: padButtons() };
		button.classList.add('ana-capturing');
		announce(t(`settings.capture.${device}`, { action: actionLabel(action) }));
	}

	function endCapture(code: Code | null): void {
		if (!capture) return;
		const { device, action } = capture;
		capture = null;
		if (code === null) {
			announce(t('settings.capture.cancelled'));
			renderControls();
			return;
		}
		const input = labelFor(device, code);
		const result = bind(ctx.settings.get().bindings, device, action, code);
		if (!result.ok) {
			announce(t('settings.refused', { input, owner: actionLabel(result.owner) }));
			renderControls();
			return;
		}
		ctx.settings.set({ bindings: result.bindings });
		renderControls();
		document.getElementById(`bind-${device}-${action}-add`)?.focus();
		announce(
			result.movedFrom
				? t('settings.moved', { input, from: actionLabel(result.movedFrom), action: actionLabel(action) })
				: t('settings.bound', { input, action: actionLabel(action) }),
		);
	}

	function padButtons(): boolean[] {
		const pad = firstPad();
		return pad ? pad.buttons.map((b) => b.pressed) : [];
	}

	function open(): void {
		if (paused) return;
		paused = true;
		ctx.time.speed = 0;
		sync();
		announce('');
		dialog.showModal();
		const pad = firstPad();
		nav.reset(pad ? pad.buttons.map((b) => b.pressed) : [], pad ? [...pad.axes] : []);
		ctx.bus.emit('game:paused', {});
	}

	function close(): void {
		if (dialog.open) dialog.close();
	}

	/**
	 * The dialog's close event is where every way out (Esc, buttons, pad) meets.
	 * Simulation stays frozen until the closing press is released: Enter
	 * clicks Resume on keydown and A or B close from the pad, and all three
	 * are game bindings, so resuming at once would hand that press to the heir.
	 */
	function onClosed(): void {
		if (!paused) return;
		capture = null;
		cancelReset(false);
		resuming = true;
		delete dialog.dataset.input;
	}

	function finishResume(): void {
		resuming = false;
		paused = false;
		ctx.time.speed = ctx.settings.get().gameSpeed;
		// Drop presses latched while paused (Space on a switch, A on a button).
		ctx.input.endStep();
		ctx.bus.emit('game:resumed', {});
	}

	function focusables(): HTMLElement[] {
		return [...dialog.querySelectorAll<HTMLElement>('button, input')].filter((e) => !e.closest('[hidden]') && !(e as HTMLButtonElement).disabled);
	}

	function padCommand(cmd: PadCommand): void {
		const active = document.activeElement as HTMLElement | null;
		const list = focusables();
		const i = active ? list.indexOf(active) : -1;
		const move = (d: number) => list[(i + d + list.length) % list.length]?.focus();
		const isRange = active instanceof HTMLInputElement && active.type === 'range';
		switch (cmd) {
			case 'up':
				return move(-1);
			case 'down':
				return move(1);
			case 'left':
			case 'right':
				if (isRange) {
					if (cmd === 'left') active.stepDown();
					else active.stepUp();
					active.dispatchEvent(new Event('input', { bubbles: true }));
					return;
				}
				return move(cmd === 'left' ? -1 : 1);
			case 'activate':
				if (active && active !== dialog && !isRange) active.click();
				return;
			case 'back':
				// B steps out of the New kingdom question before it closes the menu.
				if (reset.state === 'confirming') return cancelReset(true);
				return close();
			case 'close':
				return close();
		}
	}

	return {
		id: 'settings',
		init(c) {
			ctx = c;
			registerSettingsStrings();
			reset = new KingdomReset(c.kingdom, () => location.reload());
			build();
			c.overlay.append(dialog);
			dialog.addEventListener('close', onClosed);
			const notPad = () => delete dialog.dataset.input;
			dialog.addEventListener('pointerdown', notPad);
			dialog.addEventListener('keydown', notPad);

			const onKey = (e: KeyboardEvent) => {
				if (capture && (capture.device === 'keyboard' || e.code === 'Escape')) {
					// Swallow the key so it neither moves the heir nor closes the dialog.
					e.preventDefault();
					e.stopImmediatePropagation();
					if (!e.repeat) endCapture(e.code === 'Escape' ? null : e.code);
					return;
				}
				if (e.repeat) return;
				const pauseKeys = ctx.settings.get().bindings.keyboard.pause;
				// Esc always opens and closes the menu, even when remapped away from pause.
				if (!paused && e.code === 'Escape' && !pauseKeys.includes('Escape')) open();
				else if (paused && e.code !== 'Escape' && pauseKeys.includes(e.code)) {
					e.preventDefault();
					close();
				}
			};
			const onMouse = (e: MouseEvent) => {
				if (capture?.device !== 'keyboard') return;
				e.preventDefault();
				e.stopImmediatePropagation();
				endCapture(`Mouse${e.button}`);
			};
			const noContext = (e: Event) => {
				// While open, not just while capturing: binding Mouse2 ends the capture before its contextmenu fires.
				if (paused) e.preventDefault();
			};
			// Capture phase on window runs before core input's listeners.
			window.addEventListener('keydown', onKey, true);
			window.addEventListener('mousedown', onMouse, true);
			window.addEventListener('contextmenu', noContext, true);
			cleanups.push(() => {
				window.removeEventListener('keydown', onKey, true);
				window.removeEventListener('mousedown', onMouse, true);
				window.removeEventListener('contextmenu', noContext, true);
			});

			c.bus.on('settings:changed', () => {
				// Core's handler ran first and restored the time scale from gameSpeed.
				if (paused) c.time.speed = 0;
				if (paused) sync();
			});

			c.debug.action('setSettings', ((patch: Parameters<typeof c.settings.set>[0]) => c.settings.set(patch)) as never);
			c.debug.action('openMenu', (() => open()) as never);
			c.debug.action('closeMenu', (() => close()) as never);
			c.debug.expose('paused', () => paused);
		},
		frame(_alpha, realDt) {
			const held = ctx.input.held('pause');
			const rising = held && !pauseWasHeld;
			pauseWasHeld = held;
			if (!paused) {
				if (rising) open();
				return;
			}
			if (resuming) {
				if (!BUTTON_ACTIONS.some((a) => ctx.input.held(a))) finishResume();
				return;
			}
			if (capture) {
				capture.elapsed += realDt;
				if (capture.device === 'gamepad') {
					const now = padButtons();
					const index = now.findIndex((p, i) => p && !capture!.padStart[i]);
					// Release tracking: a button held at capture start can be chosen once released and pressed again.
					capture.padStart = capture.padStart.map((p, i) => p && !!now[i]);
					if (index >= 0) {
						endCapture(index);
						const pad = firstPad();
						nav.reset(now, pad ? [...pad.axes] : []);
						return;
					}
				}
				if (capture && capture.elapsed > CAPTURE_TIMEOUT) endCapture(null);
				return;
			}
			const pad = firstPad();
			if (!pad) return;
			for (const cmd of nav.poll(pad.buttons.map((b) => b.pressed), [...pad.axes], realDt)) {
				// Programmatic focus after a mouse click may not match :focus-visible; this keeps the ring.
				dialog.dataset.input = 'pad';
				padCommand(cmd);
			}
		},
		dispose() {
			for (const fn of cleanups) fn();
			dialog.remove();
		},
	};
}

function firstPad(): Gamepad | null {
	if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
	for (const pad of navigator.getGamepads()) if (pad && pad.connected) return pad;
	return null;
}
