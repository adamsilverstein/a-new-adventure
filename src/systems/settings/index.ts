import { creditGroups } from '@core/credits';
import { controlSvg } from '@art/glyphs';
import type { GameContext, GameSystem } from '@core/context';
import { ACTIONS, DEFAULT_BINDINGS, type Action } from '@core/input/bindings';
import type { InputDevice } from '@core/input/input';
import { KingdomReset } from '@core/reset';
import type { Settings } from '@core/settings';
import { t } from '@core/strings';
import { ROOMS, START_ROOM } from '../world/rooms';
import { familyTree } from './family';
import { goalShown, nextGoal, pointerTo, seenAll, type Pointing } from './goal';
import { LostTracker } from './lost';
import { onHide, watchHidden } from './hide';
import { layoutRooms, mapRooms } from './mapgrid';
import { Minimap, MINIMAP_REACH, minimapCells, minimapFloor, minimapRoom, minimapScale, MINIMAP_UNREADABLE_SCALE, missedFresh, missedGoal } from './minimap';
import { arrowCommand, type ArrowTarget, PadNavigator, padAxes, type PadCommand, sliderKey } from './padnav';
import { readOn, runsOn } from './readon';
import { heldUpright, onLevel, watchUpright } from './portrait';
import { createFamilyPortraits } from './portraits';
import { controlLines } from './controls';
import { bind, labelFor, unbind, type Code, type Device } from './remap';
import { goalIcon, goalLine, renderFamily, renderMap } from './screens';
import { StaleNotice } from './stale';
import { registerSettingsStrings } from './strings';
import { TurnCard } from './turncard';
import './settings.css';

/** Seconds before an unanswered remap capture gives up. */
const CAPTURE_TIMEOUT = 6;
/** Every device the footer has hints for; the footer is as tall as the tallest of them. */
const FOOT_DEVICES: readonly InputDevice[] = ['keyboard', 'gamepad', 'touch'];
/** A screen under this many em tall (720p from 150% text) counts as short: see fitFooter. */
const COMPACT_BELOW_EM = 32;
/** A slider's thumb as browsers draw it, near enough, and how far a finger moves along one before it is a slide. */
const THUMB_PX = 16;
const SLIDE_AFTER_PX = 8;

type SliderKey = 'gameSpeed' | 'damageTaken' | 'textScale' | 'screenShake' | 'volume' | 'musicVolume' | 'sfxVolume';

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
	musicVolume: { key: 'musicVolume', min: 0, max: 1, step: 0.05, format: (v) => (v === 0 ? t('settings.off') : percent(v)) },
	sfxVolume: { key: 'sfxVolume', min: 0, max: 1, step: 0.05, format: (v) => (v === 0 ? t('settings.off') : percent(v)) },
};

/** Actions a closing press could trigger. Movement is fine to carry through. */
const BUTTON_ACTIONS = ACTIONS.filter((a) => !a.startsWith('move'));

const actionLabel = (a: Action) => t(`action.${a}`);

const TABS = ['settings', 'family', 'map'] as const;
type Tab = (typeof TABS)[number];

/**
 * settings/ (#8): the pause menu and accessibility UI. The store lives in core
 * (ctx.settings); this system is UI only. Pausing sets the time scale to 0 so
 * simulation stops while frame() systems (camera, hud) keep drawing.
 */
export function createSettingsSystem(): GameSystem {
	let ctx: GameContext;
	let paused = false;
	/** The title screen is up (#580): its own keys, so the menu opens there only when the title asks. */
	let titled = false;
	/** The menu has closed but a button that closed it (Enter, A, B, Start) is still down. */
	let resuming = false;
	/** Buttons down on the first frame after the menu closed: the closing press. Only these hold the resume (#214). */
	let closingHeld: Action[] | null = null;
	/** The map key went down while resuming: open the map once play resumes. */
	let mapWhileResuming = false;
	let pauseWasHeld = false;
	let mapWasHeld = false;
	let tab: Tab = 'settings';
	/** Writes the Map tab's line again for the layout it is in; set each time the map is drawn. */
	let relineMap: (opts?: { here?: boolean }) => void = () => {};
	const minimap = new Minimap();
	const lost = new LostTracker();
	/** Rooms the family had seen before the heir walked in: `visited` is already set by room:entered. */
	const seenRooms = new Set<string>();
	/** What leads to the goal from the heir's room, worked out as they walk in. */
	let pointing: Pointing | null = null;
	let pointed = false;
	/** generation/ is asking whether the heir stays home for good. */
	let asking = false;
	/** A cinematic, or a generation's card, has the screen: the heir isn't being played, though `controllable` stays true. */
	let watching = false;
	let carded = false;
	const layout = layoutRooms(ROOMS);
	const tabButtons = new Map<Tab, HTMLButtonElement>();
	const panels = new Map<Tab, HTMLElement>();
	let familyList: HTMLElement;
	let portraits: ReturnType<typeof createFamilyPortraits>;
	let mapGrid: HTMLElement;
	let mapDetail: HTMLElement;
	let mapGoal: HTMLElement;
	let mapGoalFoot: HTMLElement;
	let resumeButton: HTMLButtonElement;
	/** The last focused control, so ui-move plays only when focus really moves (not when a redraw restores it). */
	let lastFocus: { el: Element; id: string } | null = null;
	let quietFocus = false;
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
	const toggles = new Map<'colourSafe' | 'rumble' | 'shake' | 'minimap' | 'pointer', HTMLInputElement>();
	let status: HTMLElement;
	let controls: HTMLElement;
	/** Footer controls and menu keys, drawn for the last device used (#211). */
	let footControls: HTMLElement;
	let footNav: HTMLElement;
	/** Both of those: in the footer, or at the end of the open tab's panel on a short screen. */
	let footHints: HTMLElement;
	let footer: HTMLElement;
	let footDevice: InputDevice = 'keyboard';
	/** The heir's spell, for the Cast button's glyph in the touch footer. */
	let spellId: string | null = null;
	let shakeRow: HTMLElement;
	let reset: KingdomReset;
	/** Up once another tab has saved this kingdom past this one (#406). Nothing resumes after that. */
	let stale: StaleNotice;
	let turn: TurnCard;
	/** The turn card paused the game itself (#428), and whether the page hid while it did. */
	let turnHolds = false;
	let hidUpright = false;
	let kingdomSummary: HTMLElement;
	let kingdomAsk: HTMLElement;
	let kingdomConfirm: HTMLElement;
	/** Resets the key and pad bindings, which touch has none of: away with their rows (#457). */
	let resetControls: HTMLButtonElement;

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
		// Only a real change: a finger that lifts where the slider already was saves nothing.
		const save = () => {
			const value = Number(input.value);
			if (value !== ctx.settings.get()[def.key]) ctx.settings.set({ [def.key]: value } as Partial<Settings>);
		};
		const show = (value: number) => {
			input.value = String(value);
			output.textContent = def.format(Number(input.value));
			input.setAttribute('aria-valuetext', output.textContent);
		};
		sliders.set(def.key, { input, output });
		const label = def.key === 'screenShake' ? t('settings.shakeStrength') : t(`settings.${def.key}`);
		const row = el('div', { className: 'ana-row ana-slider' }, el('label', { htmlFor: id }, label), input, output);
		const held = holdForLift(row, input, show, save, () => show(ctx.settings.get()[def.key]));
		// A finger's change shows at once and is saved when it lifts.
		input.addEventListener('input', () => (held() ? show(Number(input.value)) : save()));
		return row;
	}

	/**
	 * A finger on a slider (#427). What it does is saved when it lifts, since until then the browser may
	 * take the drag for a scroll (pointercancel), and the slider goes back to where it was. In the touch
	 * layout the slider takes no pointer (settings.css), because a browser jumps it to a finger as it lands:
	 * the row sets it there, on a slide along it or a tap. Returns whether a finger is on it now.
	 */
	function holdForLift(row: HTMLElement, input: HTMLInputElement, show: (value: number) => void, save: () => void, restore: () => void): () => boolean {
		/** `ours`: the row is working the slider. `touch`: a finger, whose change waits. */
		let down: { id: number; x: number; y: number; sliding: boolean; ours: boolean; touch: boolean } | null = null;
		const set = (x: number) => {
			const box = input.getBoundingClientRect();
			const along = Math.min(1, Math.max(0, (x - box.left - THUMB_PX / 2) / (box.width - THUMB_PX)));
			// The input rounds this to its own step.
			show(Number(input.min) + along * (Number(input.max) - Number(input.min)));
			if (!down?.touch) save();
		};
		row.addEventListener('pointerdown', (e) => {
			const box = input.getBoundingClientRect();
			const ours = dialog.dataset.device === 'touch';
			const touch = e.pointerType === 'touch';
			if (down || (!ours && !touch) || e.clientX < box.left || e.clientX > box.right) return;
			// Not on the label's line over a stacked slider (#458): only on the slider, or a few px off it.
			if (e.clientY < box.top - SLIDE_AFTER_PX || e.clientY > box.bottom + SLIDE_AFTER_PX) return;
			down = { id: e.pointerId, x: e.clientX, y: e.clientY, sliding: false, ours, touch };
			if (ours) row.setPointerCapture(e.pointerId);
		});
		row.addEventListener('pointermove', (e) => {
			if (down?.id !== e.pointerId || !down.ours) return;
			const dx = Math.abs(e.clientX - down.x);
			if (!down.sliding && (dx < SLIDE_AFTER_PX || dx < Math.abs(e.clientY - down.y))) return;
			down.sliding = true;
			set(e.clientX);
		});
		row.addEventListener('pointerup', (e) => {
			if (down?.id !== e.pointerId) return;
			if (down.ours && !down.sliding) set(e.clientX);
			down = null;
			save();
		});
		row.addEventListener('pointercancel', (e) => {
			if (down?.id !== e.pointerId) return;
			down = null;
			restore();
		});
		// The menu closing under a finger (Esc, the pad, Start) drops the slide: its lift comes after the close,
		// and must not save or apply a value in play (#457).
		dialog.addEventListener('close', () => {
			if (!down) return;
			const { id, ours } = down;
			down = null;
			if (ours && row.hasPointerCapture(id)) row.releasePointerCapture(id);
			restore();
		});
		return () => !!down?.touch;
	}

	function toggleRow(key: 'colourSafe' | 'rumble' | 'shake' | 'minimap' | 'pointer', label: string, hint?: string): HTMLElement {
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
		const resume = el('button', { type: 'button', className: 'ana-primary', autofocus: true, id: 'menu-resume' }, t('settings.resume'));
		resumeButton = resume;
		resume.addEventListener('click', () => close());
		status = el('p', { className: 'ana-status', id: 'settings-status' });
		status.setAttribute('role', 'status');
		controls = el('div', { className: 'ana-controls' });
		shakeRow = sliderRow(SLIDERS.screenShake);
		resetControls = el('button', { type: 'button', id: 'reset-controls' }, t('settings.resetControls'));
		resetControls.addEventListener('click', () => {
			ctx.settings.set({ bindings: structuredClone(DEFAULT_BINDINGS) });
			announce(t('settings.resetDone'));
		});
		const resetAll = el('button', { type: 'button' }, t('settings.resetAll'));
		resetAll.addEventListener('click', () => {
			ctx.settings.reset();
			announce(t('settings.resetDone'));
		});

		footControls = el('p', { className: 'ana-hint ana-foot-controls', id: 'pause-controls' });
		footNav = el('p', { className: 'ana-hint', id: 'pause-nav' });
		footHints = el('div', { className: 'ana-foot-hints' }, footControls, footNav);
		footer = el('footer', { className: 'ana-menu-foot' }, status, footHints);

		const tablist = el('div', { className: 'ana-tabs' });
		tablist.setAttribute('role', 'tablist');
		tablist.setAttribute('aria-labelledby', 'settings-title');
		for (const id of TABS) {
			const button = el('button', { type: 'button', id: `tab-${id}`, className: 'ana-tab' }, t(`settings.tab.${id}`));
			button.setAttribute('role', 'tab');
			button.dataset.label = t(`settings.tab.${id}`);
			button.setAttribute('aria-controls', `panel-${id}`);
			button.addEventListener('click', () => showTab(id));
			button.addEventListener('keydown', (e) => {
				if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
				e.preventDefault();
				stepTab(e.key === 'ArrowLeft' ? -1 : 1);
			});
			tablist.append(button);
			tabButtons.set(id, button);
		}
		familyList = el('ol', { className: 'family-list' });
		mapGrid = el('div', { className: 'map-grid' });
		mapDetail = el('p', { className: 'map-detail', id: 'map-detail' });
		mapDetail.setAttribute('aria-live', 'polite');
		// Pinned to the panel's top (its foot on a short screen), so it stays in view however far the map runs (#437).
		mapGoal = el('p', { className: 'map-goal', id: 'map-goal' });
		// The short screen shows this copy over the footer instead (see settings.css). The first one is the one read out.
		mapGoalFoot = el('p', { className: 'map-goal-foot', hidden: true });
		mapGoalFoot.setAttribute('aria-hidden', 'true');
		const ARROWS: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
		mapGrid.addEventListener('keydown', (e) => {
			const dir = ARROWS[e.key];
			const from = e.target as HTMLElement;
			if (!dir || !from.classList.contains('map-room')) return;
			e.preventDefault();
			mapNeighbour(from, dir)?.focus();
		});

		const settingsPanel = el(
				'div',
				{ className: 'ana-menu-body', id: 'panel-settings' },
				section(t('settings.assist'), sliderRow(SLIDERS.gameSpeed), sliderRow(SLIDERS.damageTaken)),
				section(
					t('settings.display'),
					sliderRow(SLIDERS.textScale),
					toggleRow('colourSafe', t('settings.colourSafe'), t('settings.colourSafe.hint')),
					toggleRow('minimap', t('settings.minimap'), t('settings.minimap.hint')),
					toggleRow('pointer', t('settings.pointer'), t('settings.pointer.hint')),
				),
				section(
					t('settings.feel'),
					toggleRow('shake', t('settings.screenShake')),
					shakeRow,
					toggleRow('rumble', t('settings.rumble')),
					sliderRow(SLIDERS.volume),
					sliderRow(SLIDERS.musicVolume),
					sliderRow(SLIDERS.sfxVolume),
				),
				section(t('settings.controls'), controls, el('div', { className: 'ana-buttons' }, resetControls, resetAll)),
				section(t('settings.playtest'), el('div', { className: 'ana-buttons' }, telemetryButton('download', 'menu.exportTelemetry'), telemetryButton('clipboard', 'menu.copyTelemetry'))),
				kingdomSection(),
				creditsSection(),
			);
		const familyPanel = el('div', { className: 'ana-menu-body', id: 'panel-family' }, el('p', { className: 'ana-hint' }, t('family.hint')), familyList);
		const mapPanel = el('div', { className: 'ana-menu-body', id: 'panel-map' }, mapGoal, el('p', { className: 'ana-hint' }, t('map.hint')), mapGrid, mapDetail);
		// The goal line describes the whole map, so it is read on the way in to it.
		mapPanel.setAttribute('aria-describedby', mapGoal.id);
		for (const [id, panel] of [['settings', settingsPanel], ['family', familyPanel], ['map', mapPanel]] as const) {
			panel.setAttribute('role', 'tabpanel');
			panel.setAttribute('aria-labelledby', `tab-${id}`);
			panels.set(id, panel);
		}

		dialog.append(
			// Resume before the tab row, in reading and Tab order alike.
			el('header', { className: 'ana-menu-head' }, el('h2', { id: 'settings-title' }, t('settings.title')), resume, tablist),
			settingsPanel,
			familyPanel,
			mapPanel,
			footer,
			mapGoalFoot,
		);
	}

	/**
	 * On a short screen (200% text at 720p) the header and footer left the panel a slit, so the
	 * footer's hints scroll with the panel there. The status line stays put: it is a live region.
	 */
	function fitFooter(): void {
		const compact = window.innerHeight < COMPACT_BELOW_EM * 16 * ctx.settings.get().textScale;
		const home = compact ? panels.get(tab)! : footer;
		if (footHints.parentElement !== home) home.append(footHints);
		dialog.toggleAttribute('data-compact', compact);
		// Before the map's line: the hints' height sets the panel's, and the map places its room in the panel it finds.
		reserveHints();
		// The map's line leads with the pouches and chest on a short screen only: write it for the layout it is now in (#375).
		// Not while the map is out of sight: showing it draws it fresh.
		if (tab === 'map' && dialog.open) relineMap();
	}

	/** Holds the hints at the tallest device's height, so a press or a tap that swaps them moves nothing under the pointer (#404, #426). */
	function reserveHints(): void {
		if (!dialog.open) return;
		const shown = footDevice;
		// On a short screen the hints end the panel, which is shorter mid-measure: keep its scroll from being clamped.
		const panel = panels.get(tab)!;
		const { scrollTop, scrollLeft } = panel;
		footHints.style.minBlockSize = '';
		let tallest = 0;
		// The device in use goes last, so its hints are left showing.
		for (const device of [...FOOT_DEVICES.filter((d) => d !== shown), shown]) {
			renderFooter(device);
			// Room for the reading hint whether or not this room's line needs it, so walking the map moves nothing.
			if (device === 'gamepad' && tab === 'map' && dialog.hasAttribute('data-compact')) footNav.textContent = padHint(true);
			tallest = Math.max(tallest, footHints.getBoundingClientRect().height);
		}
		footHints.style.minBlockSize = `${tallest}px`;
		syncReads();
		panel.scrollTop = scrollTop;
		panel.scrollLeft = scrollLeft;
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

	/**
	 * The recordings the game is built from (#474), as each system registered
	 * them. Filled on every open: audio/ registers its credits after this
	 * panel is built.
	 */
	let credits: HTMLElement;
	function creditsSection(): HTMLElement {
		// One stop for the keys and the pad, which move between buttons and [tabindex="0"].
		credits = el('div', { className: 'ana-credits', tabIndex: 0, id: 'settings-credits' });
		credits.setAttribute('aria-label', t('settings.credits'));
		fillCredits();
		return section(t('settings.credits'), credits);
	}

	function fillCredits(): void {
		const parts: HTMLElement[] = [];
		for (const [group, list] of creditGroups()) {
			if (!list.length) continue;
			parts.push(el('p', { className: 'ana-hint' }, t(group)));
			parts.push(el('ul', {}, ...list.map((c) => el('li', {}, t('settings.credits.line', { title: c.title, author: c.author, site: c.site, licence: c.licence })))));
		}
		credits.replaceChildren(...parts);
		credits.hidden = parts.length === 0;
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

	/** Switch tab, drawing Family and Map fresh from the save, and tell listeners which screen is up. */
	/**
	 * Where focus goes on a tab switch: the tab itself (mouse, keyboard arrows
	 * on the tab row) or the tab's first item (pad, opening).
	 */
	function showTab(next: Tab, focus: 'tab' | 'content' = 'tab'): void {
		const prev = tab;
		tab = next;
		dialog.dataset.tab = next;
		nav.restReads();
		// A New kingdom question left open would sit hidden on the Settings tab, and B would try to focus into it.
		if (next !== 'settings') cancelReset(false);
		for (const id of TABS) {
			const selected = id === next;
			const button = tabButtons.get(id)!;
			button.setAttribute('aria-selected', String(selected));
			button.tabIndex = selected ? 0 : -1;
			panels.get(id)!.hidden = !selected;
		}
		if (next === 'family') {
			const heirs = familyTree(ctx.kingdom.get(), ROOMS);
			renderFamily(familyList, heirs, ROOMS);
			portraits.fill(familyList, heirs);
		} else portraits.stop();
		mapGoalFoot.hidden = next !== 'map';
		if (next === 'map') {
			const goal = nextGoal(ctx.kingdom.get(), ROOMS, START_ROOM, ctx.entities.currentRoomId);
			// The star stands beside the line only while one is on the map.
			for (const line of [mapGoal, mapGoalFoot]) line.replaceChildren(...(goal ? [goalIcon()] : []), el('span', { className: 'map-goal-text' }, goalLine(goal, ROOMS, seenAll(ctx.kingdom.get(), ROOMS))));
			// The foot copy scrolls on a short screen, and Chrome lets Tab reach a scroller; this one is aria-hidden (#516).
			mapGoalFoot.querySelector('.map-goal-text')!.setAttribute('tabindex', '-1');
			mapGoal.dataset.goal = goal?.seal?.sealId ?? 'none';
			relineMap = renderMap(mapGrid, mapDetail, mapRooms(ctx.kingdom.get(), ROOMS, ctx.entities.currentRoomId, layout, goal), ROOMS, syncReads);
		}
		fitFooter();
		// Focus on the tab scrolls nothing, so the heir's room is brought into view here, as focusing it does (#503).
		if (next === 'map' && focus !== 'content') relineMap({ here: true });
		if (focus === 'tab') tabButtons.get(next)!.focus();
		else if (focus === 'content') firstItem(next).focus();
		if (prev === next) return;
		if (prev !== 'settings') ctx.bus.emit('screen:closed', { screen: prev });
		if (next !== 'settings') ctx.bus.emit('screen:opened', { screen: next });
	}

	/** Resume on Settings, the first heir on Family, the heir's room on Map. */
	function firstItem(id: Tab): HTMLElement {
		if (id === 'family') return familyList.querySelector<HTMLElement>('.family-heir') ?? resumeButton;
		if (id === 'map') return mapGrid.querySelector<HTMLElement>('[aria-current]') ?? mapGrid.querySelector<HTMLElement>('.map-room') ?? resumeButton;
		return resumeButton;
	}

	function stepTab(d: number, focus: 'tab' | 'content' = 'tab'): void {
		showTab(TABS[(TABS.indexOf(tab) + d + TABS.length) % TABS.length], focus);
	}

	/** The map key opens the map, and closes the menu when the map is already showing. */
	function toggleMap(): void {
		if (tab === 'map') close();
		else showTab('map', 'content');
	}

	/** telemetry/ owns the data; the menu only asks for it. */
	function telemetryButton(format: 'download' | 'clipboard', label: string): HTMLButtonElement {
		const button = el('button', { type: 'button' }, t(label));
		button.addEventListener('click', () => ctx.bus.emit('telemetry:export', { format }));
		return button;
	}

	function renderControls(): void {
		const bindings = ctx.settings.get().bindings;
		const focused = document.activeElement instanceof HTMLElement && controls.contains(document.activeElement) ? document.activeElement : null;
		const focusedId = focused?.id ?? null;
		// A removed chip is gone after the redraw: its row's next chip, or its Add button, takes focus (#457).
		const chipCell = focused?.classList.contains('ana-chip') ? [...(focused.parentElement?.children ?? [])] : [];
		const fallbackIds = chipCell.slice(chipCell.indexOf(focused!) + 1).concat(chipCell.slice(0, chipCell.indexOf(focused!)).reverse()).map((n) => n.id);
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
		if (!focusedId) return;
		const target = [focusedId, ...fallbackIds].map((id) => document.getElementById(id)).find((n) => n && controls.contains(n));
		target?.focus();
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
		toggles.get('minimap')!.checked = s.minimap;
		toggles.get('pointer')!.checked = s.pointer;
		toggles.get('shake')!.checked = s.screenShake > 0;
		shakeRow.hidden = s.screenShake === 0;
		syncKingdom();
		renderControls();
		renderFooter(footDevice);
		// New bindings can change either device's lines.
		reserveHints();
	}

	/** Work out what leads on from here. Once the minimap has its star, the two share a goal, but for a seal its keeper still bars. */
	function aimPointer(): void {
		const roomId = ctx.entities.currentRoomId;
		const save = ctx.kingdom.get();
		pointing = roomId ? pointerTo(save, ROOMS, START_ROOM, roomId) : null;
	}

	/** Ask world/ for the star, or to put it away. `fresh`: a new room was built, which starts without one. */
	function drawPointer(fresh = false): void {
		const show = lost.showing && ctx.settings.get().pointer && pointing !== null;
		if (show === pointed && !(fresh && show)) return;
		pointed = show;
		ctx.bus.emit('goal:point', { target: show ? pointing!.target : null });
	}

	/**
	 * Draw the minimap for `roomId`, fitted to the top band (#245): it never
	 * reaches the toast column or the spell glyph. It shrinks to fit, and
	 * past its floor (lower with just the neighbouring rows, #247) shows
	 * fewer rows instead.
	 */
	function drawMinimap(roomId: string | null): void {
		if (!roomId) return;
		const save = ctx.kingdom.get();
		const known = mapRooms(save, ROOMS, roomId, layout, goalShown(save, roomId) ? nextGoal(save, ROOMS, START_ROOM, roomId) : null);
		const box = ctx.overlay.getBoundingClientRect();
		const em = parseFloat(getComputedStyle(ctx.overlay).fontSize) || 16;
		// The box starts 4em down (under the generation) and has 0.5em of padding round the rooms. A south edge
		// arrow hangs 0.45em below it, inside the 5% between the band and the screen's middle.
		const room = minimapRoom(box, em);
		// Largest reach first; at each, the full stretch toward fresh rooms, then the nearer side, then none
		// (#251). The first that fits at its floor wins.
		let wider = 1;
		for (let reach = MINIMAP_REACH.y; reach >= 1; reach--) {
			for (const stretch of ['both', 'near', 'none'] as const) {
				const cells = minimapCells(known, save.generation, reach, stretch);
				minimap.render(cells, missedFresh(known, save.generation, cells), missedGoal(known, cells));
				const { scale, fits } = minimapScale(minimap.naturalSize(), room, minimapFloor(reach));
				if (fits) {
					minimap.setScale(scale);
					minimap.block('fit', false);
					return;
				}
				if (reach === 1 && stretch === 'none') wider = scale;
			}
		}
		// Reach 0, the last resort (#251): the heir's row, stretched toward fresh rooms as far as stays readable,
		// at whatever scale fits the box but no bigger than the reach-1 map it replaces (#250); no map at all
		// once even the heir's row is too small.
		for (const stretch of ['both', 'near', 'none'] as const) {
			const cells = minimapCells(known, save.generation, 0, stretch);
			minimap.render(cells, missedFresh(known, save.generation, cells), missedGoal(known, cells));
			const scale = Math.min(minimapScale(minimap.naturalSize(), room, 0).scale, wider);
			if (scale >= MINIMAP_UNREADABLE_SCALE || stretch === 'none') {
				minimap.setScale(Math.max(scale, 0.01));
				minimap.block('fit', scale < MINIMAP_UNREADABLE_SCALE);
				return;
			}
		}
	}

	/**
	 * Lays the menu out for `device` (#427): on touch every target is thumb-sized (settings.css) and the key and
	 * pad binding rows are away. The footer swaps as a press lands; this waits for the press to end (see init).
	 */
	function layoutFor(device: InputDevice): void {
		if (dialog.dataset.device === device) return;
		dialog.dataset.device = device;
		// Keys go to the dialog through whatever has focus: it must not be left on a row that is going.
		if (device === 'touch' && (controls.contains(document.activeElement) || document.activeElement === resetControls)) tabButtons.get(tab)!.focus();
		controls.hidden = device === 'touch';
		resetControls.hidden = device === 'touch';
		// The button that was listening has gone with its row.
		if (device === 'touch') endCapture(null);
		if (dialog.open) fitFooter();
	}

	/** The footer's controls and menu keys for `device`: a keyboard player never reads gamepad help, and a thumb reads neither. */
	function renderFooter(device: InputDevice): void {
		footDevice = device;
		footControls.dataset.device = device;
		footControls.replaceChildren(
			...controlLines(ctx.settings.get().bindings, device, spellId !== null).map(({ action, keys, control }) => {
				const line = el('span', { className: 'ana-foot-control' }, ...keys.map((k) => el('kbd', {}, k)));
				// The on-screen control's own glyph; the action's name beside it is what a screen reader gets.
				if (control) line.insertAdjacentHTML('beforeend', `<kbd>${controlSvg(control, 'ana-foot-glyph', spellId)}</kbd>`);
				line.append(' ', t(action === 'move' ? 'settings.move' : `action.${action}`));
				return line;
			}),
		);
		if (device === 'keyboard' && ctx.settings.get().bindings.keyboard.attack.includes('Mouse0')) {
			footControls.append(el('span', { className: 'ana-foot-aim' }, t('settings.aimHint')));
		}
		// Touch has no menu keys: everything in the menu is tapped.
		footNav.hidden = device === 'touch';
		footNav.textContent = device === 'touch' ? '' : device === 'gamepad' ? padHint(false) : t(titled ? 'settings.fromTitle.keysHint' : 'settings.keysHint');
		syncReads();
	}

	function padHint(reads: boolean): string {
		const hint = t(titled ? 'settings.fromTitle.padHint' : 'settings.padHint');
		return reads ? `${hint} ${t('settings.padRead')}` : hint;
	}

	/** The Map tab's lines that scroll on a short screen, in reading order: the room's, then the goal's (#516). */
	function mapLines(): HTMLElement[] {
		if (tab !== 'map' || !dialog.hasAttribute('data-compact')) return [];
		return [mapDetail, ...mapGoalFoot.querySelectorAll<HTMLElement>('.map-goal-text')];
	}

	/** Marks the lines the right stick reads, and says so in the footer, only while a pad is in use and a line runs on (#530). */
	function syncReads(): void {
		const lines = [mapDetail, ...mapGoalFoot.querySelectorAll<HTMLElement>('.map-goal-text')];
		// Measured without the caps, whose room at the side could make a line run on that fits.
		for (const line of lines) delete line.dataset.padCap;
		if (footDevice !== 'gamepad') return;
		const long = mapLines().filter(runsOn);
		for (const line of long) line.dataset.padCap = t('settings.padRead.cap');
		footNav.textContent = padHint(long.length > 0);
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

	function open(start: Tab = 'settings', held = false): void {
		// `held`: the turn card's pause becomes the menu's (#428), so nothing is paused twice.
		if (paused && !held) return;
		paused = true;
		ctx.time.speed = 0;
		minimap.block('paused', true);
		footDevice = ctx.input.device;
		layoutFor(footDevice);
		sync();
		announce('');
		fillCredits();
		// Over the title screen no game is paused, so there is none to resume.
		dialog.querySelector('#settings-title')!.textContent = t(titled ? 'settings.fromTitle.title' : 'settings.title');
		dialog.querySelector('#menu-resume')!.textContent = t(titled ? 'settings.fromTitle.resume' : 'settings.resume');
		tab = 'settings';
		// audio/ plays ui-open itself; the focus that opening sets is not a move.
		quietFocus = true;
		dialog.showModal();
		// Paused first, then which screen: listeners see the menu open before the map or family on top of it.
		if (!held) ctx.bus.emit('game:paused', {});
		// Resume first, so it is one press away; the map key opens on the heir's room.
		showTab(start, 'content');
		quietFocus = false;
		lastFocus = document.activeElement ? { el: document.activeElement, id: document.activeElement.id } : null;
		const pad = firstPad();
		nav.reset(pad ? pad.buttons.map((b) => b.pressed) : [], pad ? padAxes(pad) : []);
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
		// A close event that arrives after the menu was opened again (pauseHidden) is old news, and so is one
		// that arrives once the turn card holds the game: turnUpright has already counted that menu as closed.
		if (dialog.open || turnHolds) return;
		portraits.stop();
		if (!paused) return;
		capture = null;
		cancelReset(false);
		if (tab !== 'settings') ctx.bus.emit('screen:closed', { screen: tab });
		tab = 'settings';
		resuming = true;
		closingHeld = null;
		mapWhileResuming = false;
		delete dialog.dataset.input;
	}

	function finishResume(): void {
		resuming = false;
		paused = false;
		minimap.block('paused', false);
		ctx.time.speed = ctx.settings.get().gameSpeed;
		// Presses made since the menu closed are the player's next move: drop only the closing press's edges.
		ctx.input.endStep(closingHeld ?? undefined);
		closingHeld = null;
		ctx.bus.emit('game:resumed', {});
		if (mapWhileResuming) {
			mapWhileResuming = false;
			open('map');
		}
	}

	/** The page hid (#422): pause as a pause press would, so the player comes back to the menu, not a live fight. */
	function pauseHidden(): void {
		// The turn card holds the game (#428): turning back lands on the menu, opened then, not under the card.
		if (turnHolds) hidUpright = true;
		// Nothing is running behind the title, so there is nothing to come back to a menu for.
		if (turn.shown || (titled && !paused)) return;
		// close() has run but the dialog's close event has not: count the menu as closed now, or this hide is lost.
		if (paused && !resuming && !dialog.open && !stale.shown) onClosed();
		const action = onHide({ paused, resuming, stale: stale.shown });
		// Closed but not yet resumed: end that resume first. No step runs before the menu is back.
		if (action === 'reopen') finishResume();
		if (action !== 'none') open();
	}

	/** The device was turned upright (#428): the card covers whatever is up, and pauses the game if nothing has. */
	function turnUpright(): void {
		if (turnHolds) return;
		if (paused && !resuming && !dialog.open && !stale.shown) onClosed();
		// The same three cases as a hide: from play, from a resume waiting on its closing press, and under a menu or the notice.
		const action = onHide({ paused, resuming, stale: stale.shown });
		if (action === 'reopen') finishResume();
		// A key, a click or a pad button under the card must not be bound.
		endCapture(null);
		turn.show();
		if (action === 'none' || paused) return;
		paused = true;
		turnHolds = true;
		hidUpright = false;
		ctx.time.speed = 0;
		minimap.block('paused', true);
		ctx.bus.emit('game:paused', {});
	}

	/** Turned back on its side: the card goes, and play carries on unless a menu or the notice holds it. */
	function turnLevel(): void {
		turn.hide();
		const action = onLevel({ holds: turnHolds, stale: stale.shown, hid: hidUpright });
		turnHolds = false;
		if (action === 'none') return;
		// The page hid meanwhile: the card's pause becomes the menu's, with no resume between them. Back to the title if that was up.
		if (action === 'menu' && !titled) return open('settings', true);
		paused = false;
		minimap.block('paused', false);
		ctx.time.speed = ctx.settings.get().gameSpeed;
		// Nothing pressed behind the card is the heir's next move.
		ctx.input.endStep();
		ctx.bus.emit('game:resumed', {});
	}

	function focusables(): HTMLElement[] {
		// The tab row is left and right (and LB and RB), so up and down never land on it.
		return [...dialog.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].filter(
			(e) => e.getAttribute('role') !== 'tab' && !e.closest('[hidden]') && !(e as HTMLButtonElement).disabled,
		);
	}

	function padCommand(cmd: PadCommand): void {
		const active = document.activeElement as HTMLElement | null;
		const list = focusables();
		const i = active ? list.indexOf(active) : -1;
		// From the tab row (after a click), down goes to Resume and up to the last item.
		const move = (d: number) => list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length]?.focus();
		const isRange = active instanceof HTMLInputElement && active.type === 'range';
		if (active?.classList.contains('map-room') && ['up', 'down', 'left', 'right'].includes(cmd)) {
			const next = mapNeighbour(active, cmd as 'up' | 'down' | 'left' | 'right');
			if (next) return next.focus();
		}
		if (active?.classList.contains('family-heir') && (cmd === 'up' || cmd === 'down') && readCard(active, cmd === 'down' ? 1 : -1)) return;
		switch (cmd) {
			case 'prevTab':
			case 'nextTab':
				return stepTab(cmd === 'prevTab' ? -1 : 1, 'content');
			case 'map':
				return toggleMap();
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
				{
					// Along a row of buttons (Keep and Erase, the reset pair) left and right move first.
					const row = active?.closest('.ana-buttons');
					if (row && active) {
						const buttons = [...row.querySelectorAll<HTMLElement>('button')].filter((b) => !(b as HTMLButtonElement).disabled);
						const next = buttons[buttons.indexOf(active) + (cmd === 'left' ? -1 : 1)];
						if (next) return next.focus();
						// Past the end of the New kingdom question, stay put: switching tab would cancel it.
						if (row.closest('.ana-confirm')) return;
					}
				}
				// Off a slider and a button row (and past the map's edge), left and right switch tabs.
				return stepTab(cmd === 'left' ? -1 : 1, 'content');
			case 'readOn':
			case 'readBack':
				// A line height of `normal` has no computed px; the fade at the line's foot is half a row tall (settings.css).
				return readOn(mapLines(), cmd === 'readOn' ? 1 : -1, (line) => 2 * parseFloat(getComputedStyle(line, '::after').height));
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

	/** An heir's card can stand taller than the list, with their letter on it (#634): read to its end before the next one. False when there is no more of it that way. */
	function readCard(card: HTMLElement, dir: 1 | -1): boolean {
		const list = card.closest<HTMLElement>('.ana-menu-body');
		if (!list) return false;
		const view = list.getBoundingClientRect();
		const box = card.getBoundingClientRect();
		const more = dir > 0 ? box.bottom - view.bottom : view.top - box.top;
		if (more <= 1) return false;
		list.scrollBy({ top: dir * Math.min(more, view.height * 0.75) });
		return true;
	}

	/**
	 * Arrow keys walk the menu like the d-pad (#211): up and down move, left
	 * and right move along a button row or switch tabs. `arrowCommand` says
	 * where a control keeps an arrow for itself. True when the key was used.
	 */
	function arrowKey(e: KeyboardEvent): boolean {
		if (e.altKey || e.ctrlKey || e.metaKey) return false;
		const active = document.activeElement as HTMLElement | null;
		if (!active || !dialog.contains(active)) return false;
		const cmd = arrowCommand(e.key, arrowTarget(active));
		if (!cmd) return false;
		e.preventDefault();
		padCommand(cmd);
		return true;
	}

	/** Only left and right, with or without Shift, set a focused slider: every other key a browser would move it by leaves it alone (#566). */
	function guardSlider(e: KeyboardEvent): void {
		const slider = document.activeElement;
		if (!(slider instanceof HTMLInputElement) || slider.type !== 'range' || !dialog.contains(slider)) return;
		const use = sliderKey(e.key, e);
		if (!use) return;
		e.preventDefault();
		if (use === 'scroll') pageScroll(slider, e.key);
	}

	/** Scrolls the list a control sits in, as a browser does for these keys on anything but a slider. */
	function pageScroll(from: HTMLElement, key: string): void {
		const list = from.closest<HTMLElement>('.ana-menu-body');
		if (!list) return;
		// About a browser's page: seven eighths of the height, so a line or two stays in view.
		const page = list.clientHeight * 0.875;
		const top = { Home: 0, End: list.scrollHeight, PageUp: list.scrollTop - page, PageDown: list.scrollTop + page }[key];
		list.scrollTo({ top });
	}

	function arrowTarget(e: HTMLElement): ArrowTarget {
		// The menu's only inputs are sliders and checkboxes.
		if (e instanceof HTMLInputElement) return e.type === 'range' ? 'slider' : 'checkbox';
		if (e.classList.contains('map-room')) return 'map';
		if (e.getAttribute('role') === 'tab') return 'tab';
		// The room's line scrolls on a short screen (#516): up and down read it there.
		return e === mapDetail ? 'line' : 'other';
	}

	/** The nearest map room in a direction, so the d-pad walks the map like the map, not like a list. */
	function mapNeighbour(from: HTMLElement, dir: 'up' | 'down' | 'left' | 'right'): HTMLElement | null {
		const at = (e: HTMLElement) => ({ x: Number(e.dataset.x), y: Number(e.dataset.y) });
		const o = at(from);
		const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
		let best: HTMLElement | null = null;
		let bestScore = Infinity;
		for (const cell of mapGrid.querySelectorAll<HTMLElement>('.map-room')) {
			const c = at(cell);
			const along = (c.x - o.x) * dx + (c.y - o.y) * dy;
			if (along <= 0) continue;
			const across = Math.abs((c.x - o.x) * dy) + Math.abs((c.y - o.y) * dx);
			const score = along + across * 2;
			if (score < bestScore) [best, bestScore] = [cell, score];
		}
		return best;
	}

	return {
		id: 'settings',
		init(c) {
			ctx = c;
			portraits = createFamilyPortraits(c.renderer, () => dialog.open && tab === 'family');
			registerSettingsStrings();
			reset = new KingdomReset(c.kingdom, () => location.reload());
			stale = new StaleNotice(() => location.reload());
			turn = new TurnCard();
			build();
			c.overlay.append(minimap.root, dialog, stale.root, turn.root);
			// Held upright as the page loads: the card is the first thing drawn, and the pause waits for every system to be listening.
			const upright = () => heldUpright((query) => window.matchMedia(query).matches);
			if (upright()) turn.show();
			c.bus.on('game:ready', () => {
				// Read again: the device may have been turned while the game loaded.
				if (upright()) turnUpright();
				else turn.hide();
				cleanups.push(watchUpright(window, (up) => (up ? turnUpright() : turnLevel())));
			});
			titled = c.options.title;
			c.bus.on('title:closed', () => (titled = false));
			c.bus.on('menu:request', ({ tab }) => open(tab));
			minimap.setAlways(c.settings.get().minimap);
			// The minimap (#193): the Map tab's data, drawn small on entering each room.
			c.bus.on('room:entered', ({ roomId }) => {
				drawMinimap(roomId);
				minimap.flash();
				aimPointer();
				if (seenRooms.has(roomId)) lost.entered(pointing?.steps ?? null);
				else lost.progress();
				seenRooms.add(roomId);
				drawPointer(true);
			});
			// The pointer (#571): shown once the player seems lost, away at the next thing found.
			for (const [id, room] of Object.entries(c.kingdom.get().rooms)) if (room.visited) seenRooms.add(id);
			for (const type of ['run:started', 'seal:broken', 'item:granted', 'chest:opened', 'wall:broken', 'guardian:resolved', 'relic:recovered', 'waystone:lit'] as const) c.bus.on(type, () => lost.progress());
			for (const type of ['enemy:telegraph', 'enemy:attack', 'enemy:hit', 'player:damaged'] as const) c.bus.on(type, () => lost.fought());
			c.bus.on('guardian:fighting', ({ on }) => lost.guardianFight(on));
			// Settled, it no longer bars its seal: point on to that.
			c.bus.on('guardian:resolved', aimPointer);
			c.bus.on('home:asked', () => (asking = true));
			c.bus.on('cinematic:ended', ({ id }) => void (id === 'home-ask' && (asking = false)));
			c.bus.on('cinematic:started', () => (watching = true));
			c.bus.on('cinematic:ended', () => (watching = false));
			c.bus.on('generation:started', () => (carded = !c.options.skipIntro));
			c.bus.on('intro:finished', () => (carded = false));
			// Refit when the room for it changes: window size and text size (#245).
			const refit = () => {
				drawMinimap(c.entities.currentRoomId);
				fitFooter();
			};
			window.addEventListener('resize', refit);
			cleanups.push(() => window.removeEventListener('resize', refit));
			// A broken seal moves the goal on, and opens the way its door kept shut (#437).
			c.bus.on('seal:broken', () => {
				drawMinimap(c.entities.currentRoomId);
				aimPointer();
			});
			c.debug.expose('pointer', () => ({ showing: pointed, seconds: lost.seconds, target: pointing?.target ?? null, steps: pointing?.steps ?? null }));
			c.bus.on('cinematic:started', () => minimap.block('cinematic', true));
			c.bus.on('cinematic:ended', () => minimap.block('cinematic', false));
			// Not on a generation card (#478): the room under it is entered there, and its glance waits for the card to go.
			// hud/ ends the card with intro:finished, at once with ?skipIntro=1 (as touch/ and player/ track it).
			c.bus.on('generation:started', () => minimap.block('card', !c.options.skipIntro));
			c.bus.on('intro:finished', () => minimap.block('card', false));
			c.bus.on('run:continue', () => minimap.block('card', false));
			// A new life's map comes after the letter and the line, unless the player wants it always (#726).
			c.bus.on('doorstep:stage', ({ stage }) => {
				minimap.block('doorstep', stage !== null && !c.settings.get().minimap);
				if (stage === null && c.entities.currentRoomId === START_ROOM) minimap.flash();
			});
			c.bus.on('player:died', () => minimap.block('dead', true));
			c.bus.on('run:started', () => minimap.block('dead', false));
			c.debug.expose('minimap', () => ({
				visible: minimap.visible,
				rooms: [...minimap.root.querySelectorAll<HTMLElement>('.minimap-room')].map((e) => e.dataset.room),
				current: minimap.root.querySelector<HTMLElement>('[data-current]')?.dataset.room ?? null,
				fresh: [...minimap.root.querySelectorAll<HTMLElement>('[data-fresh]')].map((e) => e.dataset.room),
				edges: [...minimap.root.querySelectorAll<HTMLElement>('.minimap-edge:not([hidden])')].map((e) => (e.classList.contains('minimap-edge-north') ? 'north' : 'south')),
				// #437: the ways not yet taken as drawn, and where the goal's mark is: on a room, on a way, or on the box's edge.
				ways: [...minimap.root.querySelectorAll<HTMLElement>('.minimap-way')].map((e) => ({ room: e.parentElement?.dataset.room, side: e.dataset.side })),
				goal: {
					seal: nextGoal(c.kingdom.get(), ROOMS, START_ROOM, c.entities.currentRoomId)?.seal?.sealId ?? null,
					room: minimap.root.querySelector<HTMLElement>('.minimap-room[data-goal]')?.dataset.room ?? null,
					way: [...minimap.root.querySelectorAll<HTMLElement>('.minimap-way[data-goal]')].map((e) => ({ room: e.parentElement?.dataset.room, side: e.dataset.side }))[0] ?? null,
					edge: minimap.root.querySelector<HTMLElement>('.minimap-goal-edge:not([hidden])')?.dataset.side ?? null,
				},
			}));
			c.bus.on('kingdom:stale', () => {
				// The menu steps aside, and the game stays paused behind the notice: nothing more can be saved here.
				close();
				if (!paused) {
					paused = true;
					c.time.speed = 0;
					minimap.block('paused', true);
					c.bus.emit('game:paused', {});
				}
				stale.show();
				turn.raise();
			});
			cleanups.push(watchHidden(document, pauseHidden));
			dialog.addEventListener('close', onClosed);
			dialog.addEventListener('focusin', (e) => {
				const target = e.target as HTMLElement;
				const same = lastFocus && (lastFocus.el === target || (target.id !== '' && lastFocus.id === target.id));
				lastFocus = { el: target, id: target.id };
				// Another room's line reads from its start, and stays there until the right stick is pushed again (#530).
				if (!same && target.classList.contains('map-room')) nav.restReads();
				if (!quietFocus && !same) ctx.bus.emit('fx:sound', { cue: 'ui-move' });
			});
			const notPad = (e: Event) => {
				delete dialog.dataset.input;
				// A finger gets the on-screen controls; a key, a mouse or a pen the keyboard's (#426).
				const device = e instanceof PointerEvent && e.pointerType === 'touch' ? 'touch' : 'keyboard';
				if (footDevice !== device) renderFooter(device);
				if (e instanceof KeyboardEvent) layoutFor(device);
			};
			dialog.addEventListener('pointerdown', notPad);
			dialog.addEventListener('keydown', notPad);
			// After notPad: a first key after a tap brings the binding tables back, and the scroll measures the list with them in.
			dialog.addEventListener('keydown', guardSlider);
			// A tap or a click changes the layout once it has landed, so nothing moves from under it (#404).
			// Not a tap in the binding rows: a finger on a laptop's screen rebinds too, and the rows would go from under it.
			dialog.addEventListener('click', (e) => {
				// By the path: a chip that was tapped has been redrawn by now, and is in no row.
				if (footDevice === 'touch' && e.composedPath().includes(controls)) return;
				layoutFor(footDevice);
			});
			c.bus.on('magic:changed', ({ mods }) => (spellId = mods.spell?.id ?? null));

			const onKey = (e: KeyboardEvent) => {
				if (capture && (capture.device === 'keyboard' || e.code === 'Escape')) {
					// Swallow the key so it neither moves the heir nor closes the dialog.
					e.preventDefault();
					e.stopImmediatePropagation();
					if (!e.repeat) endCapture(e.code === 'Escape' ? null : e.code);
					return;
				}
				if (stale.shown || turn.shown) {
					// Keys are for the notice's button, not the heir. The button still gets its Enter or Space. The turn card takes none.
					e.stopImmediatePropagation();
					return;
				}
				if (paused && !resuming && arrowKey(e)) return;
				if (e.repeat) return;
				const pauseKeys = ctx.settings.get().bindings.keyboard.pause;
				// Esc always opens and closes the menu, even when remapped away from pause.
				// Not over the question at the family's door, where it means "one more room" (#589).
				if (!paused && !asking && !titled && e.code === 'Escape' && !pauseKeys.includes('Escape')) open();
				else if (paused && e.code !== 'Escape' && pauseKeys.includes(e.code)) {
					e.preventDefault();
					close();
				} else if (paused && !resuming && e.code !== 'Tab' && ctx.settings.get().bindings.keyboard.map.includes(e.code)) {
					// Not while resuming: the menu is shut, and frame() opens the map once the closing press is up (#451).
					// Tab keeps moving focus inside the menu; M (or whatever else is bound) flips to the map.
					e.preventDefault();
					toggleMap();
				}
			};
			const onMouse = (e: MouseEvent) => {
				if (capture?.device !== 'keyboard') return;
				// The mouse event a browser makes of a tap is no mouse button: it would bind Mouse0, and take it from Attack (#425).
				if (ctx.input.fromTouch(e)) return;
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

			c.bus.on('settings:changed', ({ changed }) => {
				// Core's handler ran first and restored the time scale from gameSpeed.
				if (paused) c.time.speed = 0;
				if (paused) sync();
				minimap.setAlways(c.settings.get().minimap);
				if (changed.includes('textScale')) refit();
			});

			c.debug.action('setSettings', ((patch: Parameters<typeof c.settings.set>[0]) => c.settings.set(patch)) as never);
			// Loud when the menu is not up on the tab asked for: open() keeps an already paused game as it is (#456).
			c.debug.action('openMenu', ((start: Tab = 'settings') => {
				open(start);
				if (!paused || tab !== start) throw new Error(`openMenu('${start}') left ${paused ? `the ${tab} tab` : 'the menu closed'}`);
			}) as never);
			c.debug.action('closeMenu', (() => close()) as never);
			c.debug.expose('paused', () => paused);
			c.debug.expose('menuTab', () => (paused ? tab : null));
			c.debug.expose('turnCard', () => ({ shown: turn.shown, holds: turnHolds }));
			c.debug.expose('familyPortraits', () => portraits.stats());
		},
		update(dt) {
			lost.update(dt, !watching && !carded && (ctx.entities.player?.controllable ?? false));
			drawPointer();
		},
		frame(_alpha, realDt) {
			minimap.update(realDt);
			// Under the turn card the notice's button takes no pad press, and an A held as the card goes must be let go first.
			if (stale.shown) return stale.pollPad(turn.shown || (firstPad()?.buttons[0]?.pressed ?? false), !turn.shown);
			const held = ctx.input.held('pause');
			const rising = held && !pauseWasHeld;
			pauseWasHeld = held;
			const mapHeld = ctx.input.held('map');
			const mapRising = mapHeld && !mapWasHeld;
			mapWasHeld = mapHeld;
			if (turn.shown) return;
			if (!paused) {
				if (titled) return;
				if (rising) open();
				else if (mapRising) open('map');
				return;
			}
			if (resuming) {
				if (!closingHeld) {
					closingHeld = BUTTON_ACTIONS.filter((a) => ctx.input.held(a));
					// Drop presses latched while paused (Space on a switch, A on a button) and the closing press.
					ctx.input.endStep();
				} else if (mapRising && !closingHeld.includes('map')) mapWhileResuming = true;
				if (!closingHeld.some((a) => ctx.input.held(a))) finishResume();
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
						nav.reset(now, pad ? padAxes(pad) : []);
						return;
					}
				}
				if (capture && capture.elapsed > CAPTURE_TIMEOUT) endCapture(null);
				return;
			}
			const pad = firstPad();
			if (!pad) return;
			for (const cmd of nav.poll(pad.buttons.map((b) => b.pressed), padAxes(pad), realDt)) {
				// With nothing to read the right stick does nothing, not even take the hints from another device (#530).
				// Nor does one held while a command before it in this frame changed the tab or the room.
				if ((cmd === 'readOn' || cmd === 'readBack') && (nav.resting(cmd) || !mapLines().some(runsOn))) continue;
				// Programmatic focus after a mouse click may not match :focus-visible; this keeps the ring.
				dialog.dataset.input = 'pad';
				if (footDevice !== 'gamepad') renderFooter('gamepad');
				layoutFor('gamepad');
				padCommand(cmd);
			}
		},
		dispose() {
			if (paused && tab !== 'settings') ctx.bus.emit('screen:closed', { screen: tab });
			for (const fn of cleanups) fn();
			portraits.dispose();
			dialog.remove();
			stale.root.remove();
			turn.root.remove();
			minimap.root.remove();
		},
	};
}

function firstPad(): Gamepad | null {
	if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
	for (const pad of navigator.getGamepads()) if (pad && pad.connected) return pad;
	return null;
}
