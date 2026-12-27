import { controlGlyph, controlSvg } from '@art/glyphs';
import type { GameContext, GameSystem } from '@core/context';
import type { Action } from '@core/input/bindings';
import { t } from '@core/strings';
import { clickWithoutPointer, controlsShown, cooldownLeft, FieldTaps, Holds, inPlay, inReach, inStickZone, restShown, Stick, stickRadius, tapPasses, type PlayState } from './model';
import { registerTouchStrings } from './strings';
import './touch.css';

type ButtonAction = Extract<Action, 'attack' | 'dash' | 'cast' | 'interact'>;
/** The two that open the menu (#425). Nothing is held: each is one press, sent when the tap ends. */
type MenuAction = Extract<Action, 'pause' | 'map'>;

/** The cooldown ring: its length is normalised with pathLength=1, so the dash offset is the share still to run. */
const RING = '<svg class="touch-ring" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="touch-ring-track" cx="20" cy="20" r="18" pathLength="1"/><circle class="touch-ring-arc" cx="20" cy="20" r="18" pathLength="1"/></svg>';

const MENU: readonly MenuAction[] = ['pause', 'map'];

/** Laid out from the bottom right corner in this order, so a screen reader meets them as the first-run panel lists them. */
const BUTTONS: readonly ButtonAction[] = ['attack', 'dash', 'interact', 'cast'];

/**
 * touch/ (#424): the on-screen controls for a phone or tablet in landscape. A stick that floats
 * under the left thumb and four buttons under the right: Attack, Dash, Cast and Use. Everything
 * goes through `ctx.input.touch`, so play reads it as it reads a gamepad.
 */
export function createTouchSystem(): GameSystem {
	let ctx: GameContext;
	const root = document.createElement('div');
	root.id = 'touch-controls';
	root.className = 'ana-touch';
	root.hidden = true;
	// Inline so it beats index.html's `#overlay > *`: only the buttons take a finger, the rest goes through to the field.
	root.style.pointerEvents = 'none';

	const stickEl = document.createElement('div');
	stickEl.className = 'touch-stick';
	stickEl.setAttribute('aria-hidden', 'true');
	stickEl.hidden = true;
	stickEl.innerHTML = '<div class="touch-stick-knob"></div>';
	const knobEl = stickEl.firstElementChild as HTMLElement;
	// Where the stick can be (#572): it floats, so until a thumb lands nothing on screen says it is there.
	const restEl = document.createElement('div');
	restEl.className = 'touch-rest';
	restEl.setAttribute('aria-hidden', 'true');
	const buttonsEl = document.createElement('div');
	buttonsEl.className = 'touch-buttons';
	// hud/'s speech bubbles keep over the buttons, so the one a player needs to answer is never under one (#477).
	buttonsEl.dataset.keepClear = 'above';
	const menuEl = document.createElement('div');
	menuEl.className = 'touch-menu';
	root.append(restEl, stickEl, menuEl, buttonsEl);

	const stick = new Stick();
	const taps = new FieldTaps();
	let holds: Holds;
	const buttons = {} as Record<ButtonAction, HTMLButtonElement>;

	let paused = false;
	let card = false;
	let cinematic = false;
	let shown = false;
	/** A thumb has steered since the page loaded. */
	let moved = false;
	let spellId: string | null = null;
	/** Game time the cooldown ends at, and its length in seconds. */
	let castEndsAt = 0;
	let castSeconds = 0;
	let castLeft = 0;
	let detach = (): void => {};

	const state = (): PlayState => ({ paused, card, cinematic, controllable: ctx.entities.player?.controllable ?? false });

	function drawStick(): void {
		stickEl.hidden = stick.id === null;
		restEl.hidden = !restShown(shown, stick.id !== null, moved);
		if (stick.id === null) return;
		stickEl.style.setProperty('--touch-r', `${stick.radius}px`);
		stickEl.style.translate = `${stick.base.x}px ${stick.base.y}px`;
		knobEl.style.translate = `${stick.knob.x}px ${stick.knob.y}px`;
	}

	function drawHeld(): void {
		for (const action of BUTTONS) {
			const held = String(holds.held(action));
			if (buttons[action].dataset.held !== held) buttons[action].dataset.held = held;
		}
	}

	/** Lets go of the stick and every button: the controls are going, or the heir is out of the player's hands. */
	function letGo(): void {
		if (stick.end()) {
			ctx.input.touch.move(0, 0);
			drawStick();
		}
		holds.drop();
		drawHeld();
	}

	/**
	 * Pause or Map. It acts on the click, when the finger has lifted, so the menu never opens under a finger
	 * still on the glass: that finger's lift would be a click on whatever the menu put there.
	 */
	function makeMenuButton(action: MenuAction): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'touch-menu-button';
		button.dataset.action = action;
		button.setAttribute('aria-label', t(`touch.${action}`));
		button.innerHTML = controlSvg(action, 'touch-glyph');
		// No focus from a press: the menu would hand focus back here on closing, and Enter would open it again.
		button.addEventListener('pointerdown', (e) => e.preventDefault());
		// settings/ reads the press as it reads Esc or M: the menu opens on Settings, or on Map.
		button.addEventListener('click', (e) => ctx.input.touch.tap(action, e.timeStamp));
		button.addEventListener('contextmenu', (e) => e.preventDefault());
		return button;
	}

	function makeButton(action: ButtonAction): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'touch-button';
		button.dataset.action = action;
		button.dataset.held = 'false';
		button.setAttribute('aria-label', t(`touch.${action}`));
		// The shapes are shared (`@art/glyphs`): hud/ and settings/ show the same ones in their touch hints (#426).
		button.innerHTML = `${action === 'cast' ? RING : ''}${controlSvg(action, 'touch-glyph')}`;
		let lastPointerAt = -Infinity;
		button.addEventListener('pointerdown', (e) => {
			// A right or middle click is not a press.
			if (e.pointerType === 'mouse' && e.button !== 0) return;
			lastPointerAt = e.timeStamp;
			// No focus ring and no text selection from a mouse press.
			e.preventDefault();
			// A finger keeps its button when it slides off; a mouse needs asking.
			try {
				button.setPointerCapture(e.pointerId);
			} catch {
				// The pointer is already gone: its pointerup follows.
			}
			holds.press(action, e.pointerId, e.timeStamp);
			drawHeld();
		});
		// Each on its own: a mouse or pen has no last-finger release in core to fall back on.
		const up = (e: PointerEvent) => {
			lastPointerAt = e.timeStamp;
			holds.release(action, e.pointerId);
			drawHeld();
		};
		button.addEventListener('pointerup', up);
		button.addEventListener('pointercancel', up);
		button.addEventListener('lostpointercapture', up);
		// A screen reader's activation is a click with no pointer under it.
		button.addEventListener('click', (e) => {
			if (clickWithoutPointer(e.timeStamp, lastPointerAt)) ctx.input.touch.tap(action, e.timeStamp);
		});
		button.addEventListener('contextmenu', (e) => e.preventDefault());
		return button;
	}

	function drawCast(): void {
		const button = buttons.cast;
		const left = cooldownLeft(ctx.time.elapsed, castEndsAt, castSeconds);
		if (left === castLeft && button.dataset.state) return;
		castLeft = left;
		button.style.setProperty('--left', left.toFixed(3));
		const next = left > 0 ? 'cooling' : 'ready';
		if (button.dataset.state === next) return;
		button.dataset.state = next;
		button.setAttribute('aria-disabled', String(left > 0));
	}

	return {
		id: 'touch',
		init(c) {
			ctx = c;
			registerTouchStrings();
			holds = new Holds(c.input.touch);
			for (const action of BUTTONS) buttonsEl.append((buttons[action] = makeButton(action)));
			buttons.cast.hidden = true;
			buttons.interact.hidden = true;
			for (const action of MENU) menuEl.append(makeMenuButton(action));
			c.overlay.append(root);
			root.dataset.device = c.input.device;

			// The stick has no element to land on: it starts wherever a finger meets the field in the left half.
			const landed = (e: PointerEvent) => {
				if (e.pointerType !== 'touch') return;
				// Not through something in the overlay that takes the finger itself (a button, the minimap).
				const on = e.target;
				if (on instanceof Element && on !== c.overlay && c.overlay.contains(on)) return;
				// Behind a card or a cinematic there is no stick: the finger may be a tap to pass it.
				if (tapPasses(state())) return taps.land(e.pointerId);
				if (!inPlay(state()) || !inStickZone(e.clientX, window.innerWidth)) return;
				if (!stick.begin(e.pointerId, { x: e.clientX, y: e.clientY }, stickRadius(window.innerWidth, window.innerHeight))) return;
				drawStick();
			};
			const slid = (e: PointerEvent) => {
				const axis = stick.move(e.pointerId, e.clientX, e.clientY);
				if (!axis) return;
				c.input.touch.move(axis.x, axis.y);
				if (axis.x !== 0 || axis.y !== 0) moved = true;
				drawStick();
			};
			const lifted = (e: PointerEvent) => {
				// A tap that began and ended on the card or cinematic is an Interact press: hud/ passes the card on it
				// under its own rule (not in the first 0.5 s), and camera/ skips a cinematic once its skipAfterMs has passed.
				if (e.type === 'pointercancel') taps.forget(e.pointerId);
				else if (taps.lift(e.pointerId) && tapPasses(state())) c.input.touch.tap('interact');
				if (!stick.end(e.pointerId)) return;
				c.input.touch.move(0, 0);
				drawStick();
			};
			const seen = { capture: true, passive: true };
			window.addEventListener('pointerdown', landed, seen);
			window.addEventListener('pointermove', slid, seen);
			window.addEventListener('pointerup', lifted, seen);
			window.addEventListener('pointercancel', lifted, seen);
			// Core lets go of every hold and the stick when the window loses focus; a hidden page may never send the
			// finger's pointerup. Let go here too, or a button stays drawn as held and its stale pointer id swallows
			// the next press from that id (a mouse is always id 1).
			const lost = () => {
				taps.forget();
				letGo();
			};
			const hidden = () => {
				if (document.visibilityState === 'hidden') lost();
			};
			window.addEventListener('blur', lost);
			document.addEventListener('visibilitychange', hidden);
			detach = () => {
				window.removeEventListener('blur', lost);
				document.removeEventListener('visibilitychange', hidden);
				window.removeEventListener('pointerdown', landed, seen);
				window.removeEventListener('pointermove', slid, seen);
				window.removeEventListener('pointerup', lifted, seen);
				window.removeEventListener('pointercancel', lifted, seen);
			};

			// A key, a click or a pad button takes over: nothing a thumb held stays held.
			c.bus.on('input:device', ({ device }) => {
				if (device !== 'touch') letGo();
			});
			c.bus.on('game:paused', () => (paused = true));
			c.bus.on('game:resumed', () => (paused = false));
			// hud/ shows the card on generation:started and ends it with intro:finished. With ?skipIntro=1 there is no card,
			// and hud/ sends intro:finished from inside its own handler, so it is not waited for: whichever of the two
			// systems hears the start first, the answer is the same (as in core's setpiece.ts).
			c.bus.on('generation:started', () => {
				card = !c.options.skipIntro;
				castEndsAt = 0;
			});
			// The heir's fall can be tapped past too (#637), straight to that card.
			c.bus.on('player:died', () => (card = true));
			c.bus.on('intro:finished', () => (card = false));
			c.bus.on('run:continue', () => (card = false));
			c.bus.on('cinematic:started', () => (cinematic = true));
			c.bus.on('cinematic:ended', () => (cinematic = false));
			c.bus.on('kingdom:reset', () => (cinematic = false));
			c.bus.on('magic:changed', ({ mods }) => {
				spellId = mods.spell?.id ?? null;
				buttons.cast.querySelector('.touch-glyph')!.innerHTML = controlGlyph('cast', spellId);
			});
			c.bus.on('spell:cast', ({ cooldownMs }) => {
				castSeconds = cooldownMs / 1000;
				castEndsAt = c.time.elapsed + castSeconds;
			});

			c.debug.expose('touch', () => ({
				shown,
				stick: { down: stick.id !== null, base: { ...stick.base }, axis: { ...stick.axis } },
				held: BUTTONS.filter((action) => holds.held(action)),
				menu: shown ? [...MENU] : [],
				rest: shown && !restEl.hidden,
				use: shown && !buttons.interact.hidden,
				cast: { shown: shown && !buttons.cast.hidden, left: castLeft },
			}));
		},
		frame() {
			const now = state();
			if (!inPlay(now)) letGo();
			if (!tapPasses(now)) taps.forget();
			// The HUD makes room for Pause and Map while touch is the device, shown or not (touch.css).
			if (root.dataset.device !== ctx.input.device) root.dataset.device = ctx.input.device;
			const show = controlsShown(ctx.input.device, now);
			if (show !== shown) {
				shown = show;
				root.hidden = !show;
				if (!show) letGo();
				drawStick();
			}
			if (!shown) return;
			const player = ctx.entities.player;
			const reach = !!player && !ctx.entities.hurried && inReach(ctx.entities.interactables.all(), player.position);
			if (buttons.interact.hidden === reach) {
				buttons.interact.hidden = !reach;
				if (!reach) {
					holds.drop('interact');
					drawHeld();
				}
			}
			if (buttons.cast.hidden === (spellId !== null)) {
				buttons.cast.hidden = spellId === null;
				if (spellId === null) {
					holds.drop('cast');
					drawHeld();
				}
			}
			drawCast();
		},
		dispose() {
			detach();
			letGo();
			root.remove();
		},
	};
}
