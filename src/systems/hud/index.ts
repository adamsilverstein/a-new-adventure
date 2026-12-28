import { ICONS, pixelIcon } from '@art/ui/icons';
import { weaveInterface } from '@art/ui/stitch';
import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';
import type { Damageable } from '@core/entities';
import { prefersReducedMotion } from '@core/motion';
import { KEEP_CLEAR, keepOnScreen } from '@core/screen';
import { t } from '@core/strings';
import { FOE_SIZE } from '@core/foes';
import { BarkLayer } from './barks';
import { DashPips } from './dash';
import { ShieldPips } from './shield';
import { GuardianBar } from './guardian';
import { actionCap, capBeside, steadyCap, cardFits, CARD_FITS, capId, NEWS_SECONDS, thinLeft, CARD_HITCH_SECONDS, cardFrameSeconds, formatHearts, headRoom, heartCaps, heartFills, LEAN_SECONDS, leanedOn, lineRoundCap, nearestInteractable, clearBelow, crosses, parleyEnded, placeFightLine, placeLetter, LETTER_RETURN_SECONDS, lowHealth, pouchState, prettifyId, showsSoundHint, promptCost, sealStands, slideClear, stackLabel, teachesCast, CLUB_HINT_BLOWS, wantsClubHint, wantsDeflectHint, type ArmourLessons, type ClubLessons, type Cap, type DeflectLessons, type FightLinePlace, type LetterPlace, type ScreenRect, showsPrompt } from './model';
import { doorstepStage, isPlaceLine, type DoorstepStage } from './doorstep';
import { isDoorstep, isPerchedCaster, teachesDash } from './rooms';
import { SpellSlot } from './spell';
import { SpokenLines, type SpokenKind } from './spoken';
import { fillCap, isLesson, TeachPanel, teachKeys, type Lesson, type TeachDevice } from './teach';
import { itemAnnouncement, registerHudStrings } from './strings';
import './hud.css';

/** Generation card length. With generation/'s 2 s death delay the handoff stays well under 10 s. */
const CARD_SECONDS = 2;
/** Interact skips the card after this, so a held button from the last life doesn't. */
const CARD_SKIP_AFTER = 0.5;
/** The ancestor's letter is a glance, not a page (#634): at most 20 words, gone after this long or on leaving the room. */
const NOTE_SECONDS = 5;
const ITEM_SECONDS = 5;
/** Under this many em tall, with the on-screen controls, notes come one at a time (#472). touch.css draws the rest of that layout at the same height. */
const ONE_NOTE_BELOW_EM = 16;
/** Under this many em tall a guardian's name and bar go under the toasts. hud.css has the same 30em. */
const DOCK_GUARDIAN_BELOW_EM = 30;
/** Under this many em tall, with the on-screen controls, a place line has the toast column to itself (#532, #533): 568x320 at 100% text is 20em. */
const CAPTION_ALONE_BELOW_EM = 21;
/** Under this many em tall, whatever the heir is played with, a place line waits for the letter (#634): stacked on it, the line rose onto the heir. */
const CAPTION_AFTER_NOTE_BELOW_EM = 30;
/** The narrowest the letter or a lesson's line may be to stand between the top corners, in em of its own text. */
const NOTE_MIN_EM = 14;
/** From an ambush's enemies leaving the hedge to their feet on the ground. */
const LANDING_SECONDS = 0.7;
/** The letter's and a lesson's first place. */
const AT_FOOT: LetterPlace = { at: 'foot', shown: true, free: 0, waited: 0 };
/** How tall a body stands, in world units, for keeping the letter off it. */
const BODY_HEIGHT = 1.8;
/**
 * Presses that skip the card and confirm the continue prompt: Interact (E, Enter, gamepad Y/B).
 * Attack and Dash never do, so mashing them through a losing fight can't skip the card (#207).
 */
const CONFIRM_ACTIONS = ['interact'] as const;
/** The pad's south button (A / Cross), the menu confirm. It also confirms the prompt, but never skips the card. */
const PAD_CONFIRM_BUTTON = 0;
/** Pad A is Dash in play, so it confirms only on a press that starts this long after the prompt shows. */
const PAD_CONFIRM_LOCK_SECONDS = 0.3;
/** Metres above an interactable's position where its prompt bubble sits. */
const PROMPT_HEIGHT = 1.4;
/** Pixels the prompt keeps under the guardian's name and bar. */
const PROMPT_CLEAR = 4;
/** How fast the key cap slides back over its target once the heir is out of the way, in px a second (#741). */
const PROMPT_SLIDE = 210;
/** Card length when it carries a chronicle line, so the line can be read before it goes. */
const CHRONICLE_CARD_SECONDS = 3.5;
/** Guardian health share where it yields (guardian/ #65); the bar marks it with a notch. */
const GUARDIAN_YIELD_SHARE = 0.2;
/** Seconds the pouch says what a refused payment needed. */
const SHORT_SECONDS = 3;
/** As long as loot/'s own line over the heir. */
const SPILLED_SECONDS = 2.4;
/** Fights in which the family is told to grab the coins, not only how many fell. */
const GRAB_TOLD = 2;

/** The river's turn on the card: three waves for a flood, a low wave over banked ground for the silt. */
const WAVE = 'c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2 5-1';
const TURN_ICONS: Record<string, string> = {
	flood: `<path d="M2 7${WAVE}M2 13${WAVE}M2 19${WAVE}"/>`,
	silt: `<path d="M2 8${WAVE}"/><path d="M2 14h20M5 18h14M9 22h6" stroke-dasharray="3 2"/>`,
};

/** Persisted in `kingdom.systems.hud`. */
interface HudSlice {
	deflect: DeflectLessons;
	/** Optional: older saves lack it. */
	armour?: ArmourLessons;
	club?: ClubLessons;
	/** The latest generation whose heir has dashed. Optional: older saves lack it. */
	dashedIn?: number;
	/** An heir has cut a bramble (#665): the family knows. Optional: older saves lack it. */
	cutBramble?: boolean;
	/** Times it was told, beside the pouch, to grab the coins a blow knocked out. Optional: older saves lack it. */
	toldToGrab?: number;
}

/**
 * hud/ (#8): hearts, the carried pouch, the bank, generation and heir, the
 * generation card, the death veil, and inheritance (note and item). A DOM
 * overlay drawn in frame(); it never touches simulation.
 */
export function createHudSystem(): GameSystem {
	let ctx: GameContext;
	let paused = false;
	const root = document.createElement('div');
	root.id = 'hud';
	root.className = 'ana-hud';
	// Inline so it beats index.html's `#overlay > *`: the HUD never eats clicks.
	root.style.pointerEvents = 'none';

	// Icons carry role="img" labels; important changes are also read through one polite live region.
	root.innerHTML = `
		<div class="hud-tl">
			<div class="hud-hearts" role="img"></div>
			<div class="hud-coins">
				<div class="hud-pouch" role="img" data-tier="0">${pixelIcon(ICONS.bag, 'hud-bag')}<span class="hud-pouch-count">0</span></div>
				<span class="hud-spilled" hidden></span>
				<div class="hud-bank" role="img">${pixelIcon(ICONS.house, 'hud-house')}<span class="hud-bank-count">0</span></div>
			</div>
			<p class="hud-pouch-short" hidden></p>
		</div>
		<div class="hud-tr" role="img">${pixelIcon(ICONS.crown, 'hud-crown')}<span class="hud-gen"></span><span class="hud-heir"></span></div>
		<div class="hud-toasts">
			<div class="hud-item" hidden>${pixelIcon(ICONS.star, 'hud-star')}<span class="hud-item-text"><span class="hud-item-name"></span><span class="hud-item-desc" hidden></span></span></div>
			<figure class="hud-note" id="hud-note" hidden><blockquote class="hud-note-text"></blockquote><figcaption class="hud-note-author"></figcaption></figure>
		</div>
		<div class="hud-veil" hidden>
			<div class="hud-death" hidden><p class="hud-death-name"></p><p class="hud-death-relic" hidden>${pixelIcon(ICONS.bag, 'hud-bag')}<span></span></p></div>
			<div class="hud-card" id="generation-card" hidden><p class="hud-card-gen"></p><p class="hud-card-heir"></p><p class="hud-card-sound" hidden></p></div>
			<p class="hud-turn" hidden><svg class="hud-turn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"></svg><span class="hud-turn-label"></span></p>
			<p class="hud-chronicle" hidden></p>
			<button type="button" class="hud-continue" id="hud-continue" hidden></button>
		</div>
		<div class="hud-interact" id="hud-interact" hidden><kbd class="hud-interact-key"></kbd><span class="hud-interact-verb"></span><span class="hud-interact-cost" hidden>${pixelIcon(ICONS.bag, 'hud-bag')}<span></span></span></div>
		<p class="hud-live" aria-live="polite" aria-atomic="true"></p>`;
	const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as T;
	const heartsEl = $('.hud-hearts');
	const pouchEl = $('.hud-pouch');
	const pouchCount = $('.hud-pouch-count');
	const bankEl = $('.hud-bank');
	const bankCount = $('.hud-bank-count');
	const genBox = $('.hud-tr');
	/** Seconds the hearts, and the coins, still have something new to say. */
	let heartsNews = 0;
	let coinsNews = 0;
	/** The parts of the corners that can thin over an enemy winding up, each with the seconds it has left to be thin. */
	const thinnable: { el: HTMLElement; left: number; needed?: () => boolean }[] = [
		{ el: heartsEl, left: 0, needed: () => heartsNews > 0 || lowHealth(ctx.run.hearts) },
		{ el: $('.hud-coins'), left: 0, needed: () => coinsNews > 0 },
		{ el: genBox, left: 0 },
	];
	const genEl = $('.hud-gen');
	const heirEl = $('.hud-heir');
	const toasts = $('.hud-toasts');
	const itemEl = $('.hud-item');
	const itemName = $('.hud-item-name');
	const itemDesc = $('.hud-item-desc');
	const noteEl = $('.hud-note');
	const noteText = $('.hud-note-text');
	const noteAuthor = $('.hud-note-author');
	const veil = $('.hud-veil');
	const death = $('.hud-death');
	const deathName = $('.hud-death-name');
	const deathRelic = $('.hud-death-relic');
	const card = $('.hud-card');
	const cardGen = $('.hud-card-gen');
	const cardHeir = $('.hud-card-heir');
	const cardSound = $('.hud-card-sound');
	const live = $('.hud-live');
	const continueBtn = $<HTMLButtonElement>('.hud-continue');
	const interactEl = $('.hud-interact');
	const interactKey = $('.hud-interact-key');
	const interactVerb = $('.hud-interact-verb');
	const interactCost = $('.hud-interact-cost');
	const chronicleEl = $('.hud-chronicle');
	const pouchShort = $('.hud-pouch-short');
	const spilledEl = $('.hud-spilled');
	const turnEl = $('.hud-turn');
	const turnIcon = $<SVGElement>('.hud-turn-icon');
	const turnLabel = $('.hud-turn-label');
	const dash = new DashPips();
	const shield = new ShieldPips();
	const projected = new Vector3();
	const bodyAt = new Vector3();
	const barks = new BarkLayer();
	const spell = new SpellSlot();
	let guardian: GuardianBar;
	let teach: TeachPanel;
	/** The first-run controls and the Cast line each show once per page load. */
	let controlsTaught = false;
	let castTaught = false;
	/** The chronicle line for the coming card. story/ sends it just before generation:started reaches us. */
	let pendingChronicle: { text: string; spare: string } | null = null;
	let cardSeconds = CARD_SECONDS;
	/** A spell:cast answered the Cast press now being handled; without one, magic/ refused it. */
	let castAnswered = false;
	/** Copies owned per item, from the latest magic:changed. magic/ sends it before hud/ hears the item:granted. */
	let stacks: Record<string, number> = {};
	/** The spell in the slot, and the one before the latest magic:changed: what a grant found and what it added to. */
	let spellNow: string | null = null;
	let spellBefore: string | null = null;
	/** Room of the guardian on the bar. */
	let guardianRoom = '';
	/** Form (`old-stag`, `fawn`, `troll`) of the guardian on the bar, read once: its damageable is absent mid-kneel. */
	let guardianForm = '';
	/** The guardian on the bar has been open to talk, so its talk closing means the fight began. */
	let parleyOpen = false;
	/** The heir has fallen this run: guardian/ closes its talk prompt then, which is no fight. */
	let heirDown = false;
	let shortLeft = 0;
	/** The line under the pouch is about coins to grab. */
	let shortGrab = false;
	let spilledLeft = 0;
	let bossFight = false;
	/** From the first sign of one to its end. */
	let surprise = false;
	/** The doorstep's stage as last sent out, whether this life is past it, and the place line that waits (#726). */
	let stage: DoorstepStage = null;
	let stageOver = false;
	let laterLine: { id: string; text: string; durationMs: number } | null = null;
	let noteWords = '';
	let noteBy = '';
	/** The note is held back until the find over it has gone: the two don't both fit. */
	let noteWaits = false;

	let lastHearts = '';
	let lastPouch = '';
	let lastBank = -1;
	let lastGen = '';
	/** Seconds left on each timed element; card counts up so the skip window can be checked. */
	let cardTime = -1;
	/** How much colour had left the picture when hud.css was last told. */
	let drained = 0;
	/** Real seconds since the heir fell, or -1. */
	let fallTime = -1;
	let noteLeft = 0;
	/** A close-up of the heir on their knees: the controls panel leaves them the picture. */
	let kneeling = false;
	/** Seconds the controls panel still leaves the hedge to the eyes in it: from the first sign of an ambush until its first enemies have landed. */
	let dread = 0;
	let notePlace = AT_FOOT;
	let lessonPlace = AT_FOOT;
	/** Where a line said in a guardian's fight stands, or null with none up. */
	let said: FightLinePlace | null = null;
	let itemLeft = 0;
	/** Cards shown so far, for tests: the card itself may be gone before a slow runner looks. */
	let cardsShown = 0;
	/** audio/ is waiting on a key, click or tap to start the sound (#418). */
	let soundWaiting = false;
	let soundHintShown = false;
	/** Whether the last frame ran long: a run of slow frames is a slow machine, not a hitch. */
	let lastFrameSlow = false;
	/**
	 * The "Continue as <heir>" prompt. `confirmed` waits for the confirming
	 * press to be released before emitting run:continue, so it never reaches
	 * the heir that run:started makes controllable.
	 */
	let prompt: 'none' | 'shown' | 'confirmed' = 'none';
	let padConfirmWasHeld = false;
	/** Real seconds the prompt has been up, for pad A's lockout. */
	let promptTime = 0;
	/** ?skipIntro=1: continue on the next frame, without a prompt. */
	let autoContinue = false;
	/**
	 * A death handoff is waiting for run:continue: set on run:ended, cleared
	 * on run:started. generation/ starts the first run (and a reload) on its
	 * own, so only a handoff gets the prompt.
	 */
	let handoff = false;
	/** id|device|glyph of the prompt bubble last drawn, so text and announcements change only when it does. */
	let lastInteract = '';
	/** Seconds the heir has stood against a bramble. */
	let leaning = 0;
	/** That bramble, last frame. */
	let leantOn: Damageable | null = null;
	/** What the river's mark on the card was last measured for. */
	let fitted = '';
	/** The prompt's size, measured once per new target (and text size), to keep it on screen by a wall. */
	let promptSize: { width: number; height: number } | null = null;
	/** The key cap's foot from its target's point on screen, last frame. */
	let promptOff: { x: number; y: number } | null = null;

	const spoken = new SpokenLines((text) => (live.textContent = text));
	const announce = (text: string, kind?: SpokenKind, topic?: string): void => spoken.say(text, kind, topic);

	function bump(node: HTMLElement, className: string): void {
		node.classList.remove(className);
		void node.offsetWidth;
		node.classList.add(className);
	}

	function drawHearts(): void {
		const { hearts, maxHearts } = ctx.run;
		const fills = heartFills(hearts, maxHearts);
		const caps = heartCaps(maxHearts);
		const key = `${fills.join()}|${caps.join()}`;
		if (key === lastHearts) return;
		const prev = lastHearts ? (lastHearts.split('|')[0] ?? '').split(',').map(Number) : fills;
		if (lastHearts) heartsNews = NEWS_SECONDS;
		lastHearts = key;
		if (heartsEl.children.length !== fills.length) {
			heartsEl.innerHTML = fills.map(() => `<span class="hud-heart">${pixelIcon(ICONS.heartEmpty, 'hud-heart-empty')}${pixelIcon(ICONS.heart, 'hud-heart-full')}</span>`).join('');
		}
		fills.forEach((fill, i) => {
			const heart = heartsEl.children[i] as HTMLElement;
			heart.style.setProperty('--fill', String(fill));
			// A part container (fractional max hearts) draws only that much outline.
			heart.style.setProperty('--cap', String(caps[i] ?? 1));
			heart.dataset.cap = (caps[i] ?? 1) < 1 ? 'part' : 'full';
			heart.dataset.fill = fill === 1 ? 'full' : fill === 0 ? 'empty' : 'part';
			if ((prev[i] ?? fill) > fill) bump(heart, 'hud-lost');
		});
		heartsEl.dataset.low = String(hearts > 0 && hearts <= 1);
		heartsEl.setAttribute('aria-label', t('hud.hearts.label', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }));
	}

	function drawPouch(): void {
		const { pouch, hearts } = ctx.run;
		const state = pouchState(pouch, hearts);
		const key = `${pouch}|${state.tier}|${state.atRisk}`;
		if (key === lastPouch) return;
		if (lastPouch) coinsNews = NEWS_SECONDS;
		const grew = pouch > Number(pouchCount.textContent);
		lastPouch = key;
		pouchCount.textContent = String(pouch);
		pouchEl.dataset.tier = String(state.tier);
		pouchEl.dataset.risk = String(state.atRisk);
		pouchEl.setAttribute('aria-label', t(state.atRisk ? 'hud.pouch.risk' : 'hud.pouch.label', { coins: pouch }));
		if (grew) bump(pouchEl, 'hud-gain');
	}

	function drawBank(): void {
		const bank = ctx.kingdom.get().bank;
		if (bank === lastBank) return;
		if (lastBank >= 0) coinsNews = NEWS_SECONDS;
		if (lastBank >= 0 && bank > lastBank) bump(bankEl, 'hud-gain');
		lastBank = bank;
		bankCount.textContent = String(bank);
		bankEl.setAttribute('aria-label', t('hud.bank.label', { coins: bank }));
	}

	function drawGeneration(): void {
		const k = ctx.kingdom.get();
		const key = `${k.generation}|${k.heir.name}`;
		if (key === lastGen) return;
		lastGen = key;
		genEl.textContent = t('hud.generation', { generation: k.generation });
		heirEl.textContent = k.heir.name;
		genBox.setAttribute('aria-label', t('hud.generation.label', { generation: k.generation, heir: k.heir.name }));
	}

	/** Where `el` is laid out in the overlay's px, whatever its rise animation is doing. */
	function laidOut(el: HTMLElement): ScreenRect {
		let left = 0;
		let top = 0;
		for (let e: HTMLElement | null = el; e && e !== ctx.overlay; e = e.offsetParent as HTMLElement | null) {
			left += e.offsetLeft;
			top += e.offsetTop;
		}
		return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
	}

	const NOTE_CORNERS = '.hud-tl > *, .hud-tr, [data-keep-clear="true"]';
	const noteCorners = (rect: DOMRect) => cornerBoxes(rect, NOTE_CORNERS);

	/** Bring the note up, or hold it back while a find has the room. Said aloud when it comes up, so once. */
	function openNote(): void {
		noteText.textContent = noteWords;
		noteLeft = NOTE_SECONDS;
		noteEl.hidden = false;
		// Before the find is measured: the panel gives the note its room (#379).
		teach.held = true;
		stand(noteEl, 'foot');
		noteWaits = findCrowded();
		noteEl.hidden = noteWaits;
		if (noteWaits) return;
		notePlace = AT_FOOT;
		placeNote(0);
		announce(t('hud.announce.note', { author: noteBy, text: noteWords }));
	}

	function closeNote(): void {
		noteLeft = 0;
		noteWaits = false;
		noteEl.hidden = true;
	}

	/** With the note under it, the find stands off the top of the screen or over the hearts, the coins or the generation. */
	function findCrowded(): boolean {
		if (itemEl.hidden) return false;
		const box = laidOut(itemEl);
		return box.top < clearBelow(box.left, box.right, noteCorners(ctx.overlay.getBoundingClientRect()), 0);
	}

	/** At the foot, in the toast column, or at the head of the screen: between the top corners where they leave it the width, else under them. */
	function stand(el: HTMLElement, at: LetterPlace['at']): void {
		const moves = (el.dataset.at ?? 'foot') !== at;
		headStale.delete(el);
		el.dataset.at = at;
		el.removeAttribute('style');
		if (at === 'foot') {
			if (!moves) return;
			if (el === noteEl) itemEl.after(el);
			// Last in the column, but for a guardian's bar docked there.
			else toasts.insertBefore(el, guardian.root.parentElement === toasts ? guardian.root : null);
			return;
		}
		if (moves) root.insertBefore(el, veil);
		const rect = ctx.overlay.getBoundingClientRect();
		const named = guardianAtTop();
		const corners = [...noteCorners(rect), ...(named ? cornerBoxes(rect, named) : [])];
		const em = parseFloat(getComputedStyle(el).fontSize);
		const { left, right } = headRoom(corners, rect.width, em);
		// Under a guardian's name and bar, which stand in the middle.
		if (!named && right - left >= NOTE_MIN_EM * em) {
			el.style.left = `${left}px`;
			el.style.right = `${rect.width - right}px`;
		} else {
			const box = laidOut(el);
			el.style.top = `${clearBelow(box.left, box.right, corners, 0, em / 2)}px`;
		}
		for (const e of [ctx.overlay, ...ctx.overlay.querySelectorAll(NOTE_CORNERS)]) cornerSizes?.observe(e);
	}

	/** At the head of the screen, but out of sight when a corner changed size: placed again as it comes back. */
	const headStale = new Set<HTMLElement>();
	/** A pouch that fills, or larger text, grows a corner under whatever stands between them: place that again. */
	const cornerSizes =
		typeof ResizeObserver === 'undefined'
			? null
			: new ResizeObserver(() => {
					for (const el of [noteEl, teach.root]) {
						if (el.dataset.at !== 'head') continue;
						if (el.hidden) {
							headStale.add(el);
							continue;
						}
						const { visibility } = el.style;
						stand(el, 'head');
						el.style.visibility = visibility;
					}
				});

	/** The heir and the room's enemies as they stand on screen, in the overlay's px. */
	function bodyBoxes(rect: DOMRect): ScreenRect[] {
		const { player } = ctx.entities;
		return [...(player ? [bodyBox(player.position, 0.4, rect)] : []), ...foes().map((d) => foeBox(d, rect))];
	}

	const foes = () => ctx.entities.damageables.all().filter((d) => d.kind === 'enemy' && d.roomId === ctx.entities.currentRoomId);

	const foeBox = (d: Damageable, rect: DOMRect) => bodyBox(d.position(), FOE_SIZE[d.subkind]?.half ?? d.radius, rect, FOE_SIZE[d.subkind]?.height ?? BODY_HEIGHT);

	/** Thin the parts of the HUD's corners that an enemy winding up stands behind (#769). Nothing moves, and the hearts and coins stay solid while they matter. */
	function thinCorners(dt: number, rect: DOMRect): void {
		heartsNews = Math.max(0, heartsNews - dt);
		coinsNews = Math.max(0, coinsNews - dt);
		const winding = foes().filter((d) => d.windingUp?.()).map((d) => foeBox(d, rect));
		for (const part of thinnable) {
			if (winding.length === 0 && part.left === 0) continue;
			const [box] = winding.length ? boxesOf([part.el], rect) : [];
			part.left = thinLeft(part.left, dt, !!box && winding.some((b) => crosses(box, b)), part.needed?.() ?? false);
			part.el.toggleAttribute('data-thin', part.left > 0);
		}
	}

	/** Somebody standing at `at`, as they are on screen. */
	function bodyBox(at: { x: number; z: number }, radius: number, rect: DOMRect, height = BODY_HEIGHT): ScreenRect {
		const x = (v: Vector3) => ((v.x + 1) / 2) * rect.width;
		const y = (v: Vector3) => ((1 - v.y) / 2) * rect.height;
		const middle = x(projected.set(at.x, 0, at.z).project(ctx.camera));
		const bottom = y(projected);
		const top = y(projected.set(at.x, height, at.z).project(ctx.camera));
		const half = Math.abs(x(projected.setFromMatrixColumn(ctx.camera.matrixWorld, 0).multiplyScalar(radius).add(bodyAt.set(at.x, 0, at.z)).project(ctx.camera)) - middle);
		return { left: middle - half, right: middle + half, top, bottom };
	}

	/**
	 * Keep `el` off the heir and the enemies: it goes to the other end of the screen when one of them is
	 * under it, and out of sight, its time running, while both ends are taken.
	 */
	function placeClear(el: HTMLElement, was: LetterPlace, dt: number, offWarnings = false): LetterPlace {
		const rect = ctx.overlay.getBoundingClientRect();
		const bodies = [...bodyBoxes(rect), ...(offWarnings ? warningBoxes(rect) : [])];
		const place = placeLetter(was, dt, (at) => {
			if ((el.dataset.at ?? 'foot') !== at || (at === 'head' && headStale.has(el))) stand(el, at);
			const box = laidOut(el);
			return box.top >= 0 && !bodies.some((b) => crosses(box, b));
		});
		el.style.visibility = place.shown ? '' : 'hidden';
		return place;
	}

	function hideShort(): void {
		shortLeft = 0;
		shortGrab = false;
		pouchShort.hidden = true;
	}

	/** The coins knocked out are off the ground, or said elsewhere. */
	function hideSpilled(): void {
		spilledLeft = 0;
		spilledEl.hidden = true;
		if (shortGrab) hideShort();
	}

	/** `el` lies over the heir or an enemy. */
	function coversBody(el: HTMLElement): boolean {
		const box = laidOut(el);
		return bodyBoxes(ctx.overlay.getBoundingClientRect()).some((b) => crosses(box, b));
	}

	/** The ancestor's letter (#634). */
	function placeNote(dt: number): void {
		notePlace = placeClear(noteEl, notePlace, dt);
	}

	/** The circles on the ground that say where a blow lands, as they are on screen. */
	function warningBoxes(rect: DOMRect): ScreenRect[] {
		return (ctx.entities.warnings?.() ?? []).map(({ x, z, r }) => {
			const at = [-r, r].flatMap((dx) => [-r, r].map((dz) => projected.set(x + dx * Math.SQRT1_2, 0, z + dz * Math.SQRT1_2).project(ctx.camera).clone()));
			for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) at.push(projected.set(x + dx, 0, z + dz).project(ctx.camera).clone());
			const xs = at.map((v) => ((v.x + 1) / 2) * rect.width);
			const ys = at.map((v) => ((1 - v.y) / 2) * rect.height);
			return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
		});
	}

	/** The boxes a line said in a fight keeps off, besides the fight itself. */
	const SAID_CLEAR = '.hud-tl > *, .hud-tr, [data-keep-clear], .hud-guardian > *, .hud-item, .hud-note, .hud-teach, .hud-interact, .touch-stick';

	/** Put the captions back in the toast column, where place lines go. */
	function endSaid(): void {
		if (said === null) return;
		said = null;
		delete barks.captions.dataset.said;
		barks.captions.removeAttribute('style');
		toasts.prepend(barks.captions);
	}

	/** What is said while a guardian fights (#711), in the first of its places clear of the fight and the HUD. With none it is out of sight, its time waiting. */
	function placeSaid(dt: number): void {
		const el = barks.captions;
		barks.inFight = bossFight && guardian.state !== 'yield' && guardian.state !== 'resolved';
		// The last line of a fight stays where it is.
		const on = barks.captioning && (barks.inFight || said !== null);
		if (!on) return endSaid();
		if (said === null) {
			el.dataset.said = 'true';
			root.insertBefore(el, veil);
			// The controls panel makes room first, or the line would come up over it and drop to the foot a frame later.
			holdTeach();
		}
		const rect = ctx.overlay.getBoundingClientRect();
		const em = parseFloat(getComputedStyle(el).fontSize);
		said = placeFightLine(said ?? { slot: null, waited: LETTER_RETURN_SECONDS }, dt, { width: el.offsetWidth, height: el.offsetHeight }, rect, cornerBoxes(rect, SAID_CLEAR, true), [...bodyBoxes(rect), ...warningBoxes(rect)], em);
		el.style.visibility = said.slot === null ? 'hidden' : '';
		if (said.at) el.style.translate = `${said.at.x}px ${said.at.y}px`;
	}

	/** A fighting lesson, which is up while the fight is on (#664). The panel's other lines stay at the foot. */
	function placeLesson(dt: number): void {
		if (isLesson(teach.mode)) {
			// Old Tollan's keeps off his warnings too, as what is said in his fight does (#711).
			if (!teach.root.hidden) lessonPlace = placeClear(teach.root, lessonPlace, dt, teach.mode === 'club');
		} else if (lessonPlace !== AT_FOOT) {
			lessonPlace = AT_FOOT;
			stand(teach.root, 'foot');
		}
	}

	/** `spare`, the end of the line, goes on the smallest phones (hud.css). */
	function showChronicle(line: { text: string; spare: string } | null): void {
		const { text, spare } = line ?? { text: '', spare: '' };
		const rest = document.createElement('span');
		rest.className = 'hud-chronicle-spare';
		rest.textContent = spare;
		chronicleEl.replaceChildren(text.slice(0, text.length - spare.length), rest);
		chronicleEl.hidden = !text;
	}

	/** The river's turn (D37) as a mark on the card. The chronicle carries the sentence; this is only the sign. */
	function showTurn(kind: string | null): void {
		turnEl.hidden = !kind;
		if (!kind) return;
		turnEl.dataset.kind = kind;
		turnIcon.innerHTML = TURN_ICONS[kind] ?? '';
		turnLabel.textContent = t(`hud.turn.${kind}`);
		fitted = '';
	}

	/**
	 * The chronicle line is the story and the button is the way on, so both stay whole: on a card too tall for the screen
	 * the rest gives way, as `CARD_FITS` says. By the room there is, measured when something on the card changes. Offsets,
	 * not rects or the scroll height: the parts rise into place.
	 */
	function fitCard(): void {
		if (veil.hidden) return;
		const parts = [card, turnEl, chronicleEl, continueBtn];
		const shown = () => parts.filter((e) => e.offsetHeight > 0);
		const sign = () => [veil.offsetWidth, veil.offsetHeight, veil.dataset.mode, document.documentElement.dataset.setpiece, chronicleEl.textContent, continueBtn.hidden, turnEl.hidden, getComputedStyle(veil).fontSize, ...shown().map((e) => e.offsetHeight)].join('|');
		if (sign() === fitted) return;
		for (const { room, turn } of CARD_FITS) {
			if (room) veil.dataset.room = room;
			else delete veil.dataset.room;
			turnEl.dataset.fit = turn;
			const ring = 0.45 * parseFloat(getComputedStyle(continueBtn).fontSize);
			const boxes = shown().filter((e) => e !== turnEl || turn !== 'heard').map((e) => ({ top: e.offsetTop - (e === continueBtn ? ring : 0), bottom: e.offsetTop + e.offsetHeight + (e === continueBtn ? ring : 0) }));
			const pad = getComputedStyle(veil);
			if (cardFits(boxes, parseFloat(pad.paddingBlockStart), veil.offsetHeight - parseFloat(pad.paddingBlockEnd))) break;
		}
		fitted = sign();
	}

	function showCard(generation: number, heir: string): void {
		cardGen.textContent = t('hud.card.generation', { generation });
		cardHeir.textContent = heir;
		showChronicle(pendingChronicle);
		cardSeconds = pendingChronicle ? CHRONICLE_CARD_SECONDS : CARD_SECONDS;
		pendingChronicle = null;
		death.hidden = true;
		card.hidden = false;
		veil.hidden = false;
		veil.dataset.mode = 'card';
		cardTime = 0;
		cardsShown++;
		// Its place is kept under the words from the start, unseen, so nothing moves when it comes up (#667).
		if (handoff) drawContinue();
		continueBtn.hidden = !handoff;
		announce(t('hud.generation.label', { generation, heir }));
	}

	/**
	 * The card's sound hint for a pad player (#418), on or off for this frame. True on the frame it first
	 * shows, so the press that brought the pad in can't close the card before the hint is seen.
	 */
	function drawSoundHint(): boolean {
		const on = showsSoundHint({ card: cardTime >= 0, pad: ctx.input.device === 'gamepad', waiting: soundWaiting, showing: !cardSound.hidden, shownBefore: soundHintShown });
		// Spent only once it has been on screen for a frame: a card closing under it leaves it for the next card.
		if (on && !cardSound.hidden) soundHintShown = true;
		if (on === !cardSound.hidden) return false;
		cardSound.hidden = !on;
		if (!on) return false;
		cardSound.textContent = t('hud.card.sound');
		// Long enough to read, as a card with a chronicle line.
		cardSeconds = Math.max(cardSeconds, CHRONICLE_CARD_SECONDS);
		announce(cardSound.textContent);
		return true;
	}

	function finishCard(): void {
		cardTime = -1;
		cardSound.hidden = true;
		ctx.bus.emit('intro:finished', { generation: ctx.kingdom.get().generation });
		// The chronicle line stays under the Continue prompt, where there's time to read it.
		if (handoff) showPrompt();
		else {
			// Drop presses latched under the card, so the one that passed it doesn't reach the heir (#479).
			ctx.input.endStep();
			card.hidden = true;
			veil.hidden = true;
			showChronicle(null);
			showTurn(null);
		}
	}

	/** "<heir> has fallen", then the dark behind it, on whichever half of the screen the heir isn't. */
	function drawFall(): void {
		const { words, dark } = ctx.time.fall;
		const at = ctx.entities.player?.position;
		if (words === 0 && at) death.dataset.side = projected.set(at.x, 0, at.z).project(ctx.camera).y < -0.1 ? 'top' : 'bottom';
		veil.style.setProperty('--words', words.toFixed(3));
		veil.style.setProperty('--dark', dark.toFixed(3));
	}

	/** "Continue" and the key that does it; a thumb presses the button itself. The heir's name is above it, and in it for screen readers and where the name has no room. */
	function drawContinue(): void {
		const { heir } = ctx.kingdom.get();
		const device = ctx.input.device;
		const cap = device === 'touch' ? null : actionCap(ctx.settings.get().bindings, device, 'interact');
		const sig = `${heir.name}|${cap && capId(cap)}`;
		if (continueBtn.dataset.sig === sig) return;
		continueBtn.dataset.sig = sig;
		const mark = document.createElement(cap ? 'kbd' : 'span');
		mark.className = cap ? 'hud-continue-key' : 'hud-continue-play';
		if (cap) fillCap(mark, cap);
		mark.dataset.device = device;
		const [plain, named] = ['hud.continue.plain', 'hud.continue'].map((key) => {
			const words = document.createElement('span');
			words.className = key === 'hud.continue' ? 'hud-continue-named' : 'hud-continue-plain';
			words.textContent = t(key, { heir: heir.name });
			return words;
		});
		continueBtn.setAttribute('aria-label', t('hud.continue', { heir: heir.name }));
		continueBtn.replaceChildren(mark, plain!, named!);
	}

	function showPrompt(): void {
		drawContinue();
		continueBtn.hidden = false;
		veil.hidden = false;
		veil.dataset.mode = 'prompt';
		prompt = 'shown';
		promptTime = 0;
		continueBtn.focus({ focusVisible: true } as FocusOptions);
	}

	function confirm(): void {
		if (prompt !== 'shown') return;
		prompt = 'confirmed';
		continueBtn.hidden = true;
		card.hidden = true;
		veil.hidden = true;
		showChronicle(null);
		showTurn(null);
	}

	function padConfirmHeld(): boolean {
		const pad = navigator.getGamepads?.().find((p) => p?.connected);
		return pad?.buttons[PAD_CONFIRM_BUTTON]?.pressed ?? false;
	}

	function emitContinue(): void {
		prompt = 'none';
		// Drop the latched confirm press so the new heir doesn't dash, attack or interact with it.
		ctx.input.endStep();
		ctx.bus.emit('run:continue', { generation: ctx.kingdom.get().generation });
	}

	/** Someone in the room is up, a guardian is fighting, or an ambush is on its way. */
	function fight(): boolean {
		return bossFight || surprise || ctx.entities.foeUp();
	}

	/**
	 * The bramble to say "Cut" over (#665): one the heir has stood against for a moment, until the family has cut its first.
	 * Nothing else says the sword opens them, and a dark one across a way out looked like any bush. It waits while anyone
	 * in the room is up: in a fight the heir has to be seen, and a swing is no news.
	 */
	function toCut(at: { x: number; z: number }, realDt: number) {
		if (slice().cutBramble) return null;
		const found = leanedOn(ctx.entities.damageables.all().filter((d) => d.subkind === 'bramble'), at, ctx.input.move(), leantOn);
		leantOn = found;
		leaning = found && !fight() ? leaning + realDt : 0;
		if (!found || leaning < LEAN_SECONDS) return null;
		return { id: found.id, position: () => found.position(), prompt: 'hud.cut', labelled: true };
	}

	/** Something in reach that only the enemies here keep from being used. In a fight too: the fight is why. */
	const waits = (at: { x: number; z: number }) =>
		ctx.entities.interactables.all().find((i) => {
			const p = i.position();
			return !!i.waits && Math.hypot(p.x - at.x, p.z - at.z) <= i.radius && i.waits();
		}) ?? null;

	const inReach = (at: { x: number; z: number }) => ctx.entities.interactables.all().filter((i) => i.enabled() && nearestInteractable([i], at)).length;

	/**
	 * Interact prompt: a key glyph and verb over the interactable player/ would
	 * use, so a stranger learns that chests and the bank need Interact.
	 */
	function drawInteract(realDt: number): void {
		const player = ctx.entities.player;
		const free = player?.controllable && veil.hidden && !ctx.entities.hurried ? player : null;
		const use = free ? nearestInteractable(ctx.entities.interactables.all(), free.position) : null;
		// A hedge at the very edge of a chest's reach had the two keys take turns: the lean starts over.
		if (use) leaning = 0;
		const bramble = free && !use && !paused ? toCut(free.position, realDt) : null;
		const waiting = free && !use && !bramble ? waits(free.position) : null;
		const target = use ?? bramble ?? waiting;
		if (!target) {
			if (ctx.entities.hurried) spoken.dropPrompt();
			if (lastInteract) {
				lastInteract = '';
				interactEl.hidden = true;
			}
			return;
		}
		const bindings = ctx.settings.get().bindings;
		const device = ctx.input.device;
		const action = bramble ? 'attack' : 'interact';
		const cap = actionCap(bindings, device, action);
		const glyph = capId(cap);
		const line = t(target.prompt, 'promptParams' in target ? target.promptParams : undefined);
		// A toll post names its price in its prompt: say so when the pouch can't cover it (#286).
		const cost = target.id.includes(':toll:') ? promptCost(line) : null;
		const short = cost !== null && ctx.run.pouch < cost;
		const key = `${target.id}|${line}|${device}|${glyph}|${short ? ctx.run.pouch : ''}|${waiting ? 'waits' : ''}`;
		if (key !== lastInteract) {
			if (!lastInteract.startsWith(`${target.id}|`)) promptOff = null;
			lastInteract = key;
			promptSize = null;
			// On touch the cap is the Use button's hand, with no key to name (#426).
			fillCap(interactKey, cap);
			interactKey.dataset.device = device;
			interactVerb.textContent = line;
			interactEl.dataset.labelled = String(!!target.labelled);
			interactEl.dataset.short = String(short);
			interactEl.dataset.waits = String(!!waiting);
			interactCost.hidden = !short;
			if (short) (interactCost.lastElementChild as HTMLElement).textContent = t('hud.toll.short', { coins: ctx.run.pouch });
			const say = 'statement' in target && target.statement ? line : t('hud.interact', { key: capName(cap, action), verb: line.toLowerCase() });
			announce(waiting ? t('hud.announce.waits', { verb: line }) : short ? t('hud.announce.toll-short', { verb: say, coins: ctx.run.pouch }) : say, 'prompt');
		}
		// The line for screen readers has gone out either way.
		// A press works under the letter too: only the picture of it waits.
		interactEl.hidden = stage === 'letter' || !showsPrompt({ fight: fight() && !waiting, touch: device === 'touch', labelled: !!target.labelled, inReach: inReach(free!.position) });
		if (interactEl.hidden) {
			promptOff = null;
			return;
		}
		const p = target.position();
		projected.set(p.x, (p as { y?: number }).y ?? 0, p.z);
		projected.y += PROMPT_HEIGHT;
		projected.project(ctx.camera);
		const rect = ctx.overlay.getBoundingClientRect();
		// It hangs above its point; by a wall it slides in so the key cap and any price stay on screen (#339).
		promptSize ??= { width: interactEl.offsetWidth, height: interactEl.offsetHeight };
		const targetX = ((projected.x + 1) / 2) * rect.width;
		const targetY = ((1 - projected.y) / 2) * rect.height;
		const at = keepOnScreen({ x: targetX, y: targetY }, promptSize, rect, 8, { x: 0.5, y: 1 });
		// Clear of the hearts, the coins, the generation and the minimap: at 200% text on a phone they reach down to it (#477).
		// Slid aside while it still hangs over its target, else under them: pushed down, the toll's sat on the heir (#515).
		const cornerRects = cornerBoxes(rect, KEEP_CLEAR);
		at.x = slideClear({ left: at.x - promptSize.width / 2, right: at.x + promptSize.width / 2, top: at.y - promptSize.height, bottom: at.y }, cornerRects, targetX, rect.width, PROMPT_CLEAR, 8) ?? at.x;
		const span = [at.x - promptSize.width / 2, at.x + promptSize.width / 2] as const;
		const y = Math.max(at.y, clearBelow(...span, cornerRects, 0, PROMPT_CLEAR) + promptSize.height);
		// Under whatever the guardian has up at top centre that it would cross: its name, bar, choices and outcome.
		const top = guardianAtTop();
		const named = top ? cornerBoxes(rect, top) : [];
		// Beside the guardian's name where it would cross it, not under it, where it sat on the troll (#515).
		const beside = capBeside({ left: span[0], right: span[1], top: y - promptSize.height, bottom: y }, named, cornerRects, rect.width, PROMPT_CLEAR * 2, 8);
		const place = beside ?? { x: at.x, y: Math.max(y, clearBelow(...span, named, 0, PROMPT_CLEAR) + promptSize.height) };
		const { width, height } = promptSize;
		const box = { left: place.x - width / 2, right: place.x + width / 2, top: place.y - height, bottom: place.y };
		const [heir] = bodyBoxes(rect);
		const was = promptOff && keepOnScreen({ x: targetX + promptOff.x, y: targetY + promptOff.y }, promptSize, rect, 8, { x: 0.5, y: 1 });
		const foot = steadyCap(was, box, heir!, [...cornerRects, ...named], rect, PROMPT_CLEAR, 8, prefersReducedMotion() ? Infinity : PROMPT_SLIDE * realDt);
		promptOff = { x: foot.x - targetX, y: foot.y - targetY };
		interactEl.style.translate = `${foot.x}px ${foot.y}px`;
	}

	/**
	 * What a speech bubble (above or beside its speaker, #339, #356) and a
	 * page of the note (#376) keep under: the HUD's top corners (hearts and
	 * pouch, generation and heir) and any overlay box another system marks
	 * `data-keep-clear="true"` (settings/'s minimap while it shows), in the
	 * overlay's px.
	 */
	function cornerBoxes(rect: DOMRect, boxes = '.hud-tl, .hud-tr, [data-keep-clear="true"]', inSight = false): ScreenRect[] {
		return boxesOf([...ctx.overlay.querySelectorAll<HTMLElement>(boxes)].filter((e) => !inSight || e.checkVisibility({ visibilityProperty: true })), rect);
	}

	/** Where the drawn ones of `els` are, in the overlay's px. */
	function boxesOf(els: HTMLElement[], rect: DOMRect): ScreenRect[] {
		return els
			.map((e) => e.getBoundingClientRect())
			.filter((r) => r.width > 0 && r.height > 0)
			.map((r) => ({ left: r.left - rect.left, top: r.top - rect.top, right: r.right - rect.left, bottom: r.bottom - rect.top }));
	}

	const device = (): TeachDevice => ctx.input.device;

	/** What a hint calls a cap aloud: the key's or pad button's name, or the on-screen control's ("Use", "Attack"). */
	function capName(cap: string | object, control: 'attack' | 'dash' | 'interact'): string {
		return typeof cap === 'string' ? cap : t(`hud.teach.${control}`);
	}

	/** A lesson's line for the active device: Attack's caps for the deflect, Dash then Attack for a tank. */
	function lessonLine(lesson: Lesson): [Cap[], TeachDevice, string, string[]] {
		const { attack, dash } = teachKeys(ctx.settings.get().bindings, device());
		if (lesson !== 'armour') return [attack, device(), t(`hud.teach.${lesson}`), [t('hud.teach.attack')]];
		return [[...dash.slice(0, 1), ...attack.slice(0, 1)], device(), t('hud.teach.armour'), [t('hud.teach.dash'), t('hud.teach.attack')]];
	}

	/**
	 * Put a lesson's line up. The showing is counted once it is on screen (drawTeach), so one held out of sight
	 * isn't spent unseen (#393).
	 */
	function showLesson(lesson: Lesson): void {
		lessonUnseen = lesson;
		teach.showLesson(lesson, ...lessonLine(lesson));
		const { attack, dash } = teachKeys(ctx.settings.get().bindings, device());
		const name = (cap: Cap | undefined, control: 'attack' | 'dash') => (cap === undefined ? '' : capName(cap, control));
		announce(t(`hud.announce.${lesson}`, { key: name(attack[0], 'attack'), dash: name(dash[0], 'dash') }), 'lesson', lesson);
	}

	/** The heir did it: tick its line off, or drop one not yet on screen. */
	function lessonLearned(lesson: Lesson): void {
		ctx.kingdom.save();
		if (teach.mode === lesson) {
			// A hint not yet on screen is dropped, not ticked: the note may have gone this frame, before drawTeach has shown it.
			if (lessonUnseen) {
				lessonUnseen = null;
				teach.lineOver();
			} else {
				// As things stand now, not as of the last frame drawn: a hint behind a note or a bubble is dropped, not ticked.
				holdTeach();
				teach.learned(lesson);
			}
			// Read out either way: the hint was, when it came up.
			spoken.learned(lesson);
			announce(t({ deflect: 'hud.announce.deflected', armour: 'hud.announce.armour-broken', club: 'hud.announce.club-struck' }[lesson]), 'lesson');
		}
	}

	const slice = (): HudSlice => ctx.kingdom.slice<HudSlice>('hud', () => ({ deflect: { shown: 0, deflected: false } }));
	const lessons = (): DeflectLessons => slice().deflect;
	const armourLessons = (): ArmourLessons => (slice().armour ??= { shown: 0, broken: false });

	const clubLessons = (): ClubLessons => (slice().club ??= { shown: 0 });
	/** Blows of this heir that Old Tollan's hide turned. */
	let turned = 0;

	/** This heir has dashed, so a fall needs no word about it (#572). */
	const hasDashed = (): boolean => slice().dashedIn === ctx.kingdom.get().generation;

	/** The Cast line for the active device: its words, and on touch the Cast button's glyph where a key's name would be. */
	function castLine(spellId: string): Parameters<TeachPanel['showCast']> {
		const cap = actionCap(ctx.settings.get().bindings, device(), 'cast', spellId);
		const hole = '\n';
		return [lineRoundCap(t('hud.teach.cast', { spell: spellLabel(spellId), key: hole }), hole, cap), device(), t('hud.touch.cast')];
	}

	/** The Cast binding for the active device, shown on the spell glyph. On touch the glyph is the Cast button's own, and has no key. */
	function drawSpellKey(): void {
		if (spell.state === 'none') return;
		const cap = actionCap(ctx.settings.get().bindings, device(), 'cast');
		spell.setKey(typeof cap === 'string' ? cap : '', device());
	}

	/** The spell the Cast line on show is about. */
	let castSpell: string | null = null;
	/** The panel was held on the last frame drawn. */
	let teachHolding = false;
	/** The pointer's star is up (#571). */
	let starUp = false;
	/** A lesson is up for this heir and has yet to be on screen, so it isn't one of the three showings yet (#393). */
	let lessonUnseen: Lesson | null = null;

	/** The HUD is under `em` of its text tall. */
	const underEm = (em: number) => root.clientHeight < em * parseFloat(getComputedStyle(root).fontSize);

	/** The on-screen controls are up and the HUD is under `em` of its text tall. */
	const shorterThan = (em: number) => device() === 'touch' && underEm(em);

	/** At top centre, the guardian's name and bar hid the guardian on a short screen: there they stand under the toasts. */
	function dockGuardian(): void {
		const docked = underEm(DOCK_GUARDIAN_BELOW_EM);
		if (docked === (guardian.root.parentElement === toasts)) return;
		if (docked) toasts.append(guardian.root);
		else root.insertBefore(guardian.root, veil);
	}

	/** What a prompt and a bubble keep off at top centre: the guardian's name, bar, choices and outcome, or null with none there. */
	const guardianAtTop = () => (guardian.root.hidden || guardian.root.parentElement === toasts ? null : '.hud-guardian > *');

	/**
	 * On the shortest screens a place line waits out of sight, its time untouched, while an item's toast is up:
	 * stacked over it, the line ran off the top and over the coins (#533). On any short screen it waits for the ancestor's letter (#634).
	 */
	function drawCaptions(): void {
		barks.captions.hidden = (!itemEl.hidden && shorterThan(CAPTION_ALONE_BELOW_EM)) || (!noteEl.hidden && underEm(CAPTION_AFTER_NOTE_BELOW_EM));
	}

	/**
	 * The note and a speaker's bubble are each read once; the panel waits for both (#379, #395). On the shortest
	 * screens with the on-screen controls it waits for an item's toast too, with its time untouched, since the two
	 * stacked are taller than the room beside the hearts and the buttons (#472). There it waits for a place line as well:
	 * the line over it rose onto what it names, such as the village waystone (#532).
	 * On every screen it leaves a kneeling guardian the picture until the heir has chosen (#791).
	 */
	function holdTeach(): boolean {
		const crowded = !itemEl.hidden && shorterThan(ONE_NOTE_BELOW_EM);
		const read = !noteEl.hidden || noteWaits || barks.speaking || crowded || kneeling || dread > 0;
		// A guardian's words take its place, as they would from a bubble (#711).
		const hold = read || guardian.state === 'yield' || (barks.captioning && (barks.inFight || shorterThan(CAPTION_ALONE_BELOW_EM)));
		teach.held = hold;
		// Out of the way of a place line or a kneeling guardian only for room: what the heir tries meanwhile still ticks (#538).
		teach.countsWhileHeld = hold && !read;
		return hold;
	}

	/** Where the doorstep stands now, for the room the heir is in. */
	function readStage(): DoorstepStage {
		const save = ctx.kingdom.get();
		return stageOver ? null : doorstepStage({
			generation: save.generation,
			home: isDoorstep(ctx.entities.currentRoomId) && ctx.run.roomsVisited.length <= 1,
			chestOpened: save.inheritedChest.opened,
			letter: !noteEl.hidden || noteWaits,
			line: laterLine !== null || barks.captioning,
		});
	}

	/** Bring up what waited for the letter, and tell the others when their turn comes. */
	function drawDoorstep(): void {
		// Until run:started the room and what the run has seen are still the last heir's.
		if (handoff || !veil.hidden || !ctx.entities.player?.controllable) return;
		const now = readStage();
		if (laterLine && now === 'line' && !barks.speaking) {
			barks.show(laterLine.text, null, null, laterLine.durationMs, laterLine.id);
			announce(laterLine.text);
			ctx.bus.emit('bark:held', { id: laterLine.id, waits: false });
			laterLine = null;
		}
		stageOver ||= now === null;
		if (now === stage) return;
		stage = now;
		ctx.bus.emit('doorstep:stage', { stage });
	}

	/** First-run controls: follow the device, tick off what the heir tries, and count down while playing. */
	function drawTeach(realDt: number): void {
		if (!paused) dread = Math.max(0, dread - realDt * ctx.time.speed);
		const hold = holdTeach();
		// The press that raised the bubble or the note is read on this same frame, so it still counts: talking is the first thing Use does.
		const starting = hold && !teachHolding;
		teachHolding = hold;
		if (teach.mode !== lessonUnseen) lessonUnseen = null;
		placeLesson(realDt);
		if (teach.mode === 'none' || paused) return;
		if (lessonUnseen && !hold && lessonPlace.shown) {
			// On screen for the first time: this is the showing, not the caster's spawn.
			const known = { deflect: lessons, armour: armourLessons, club: clubLessons }[lessonUnseen]();
			lessonUnseen = null;
			known.generation = ctx.kingdom.get().generation;
			known.shown++;
			ctx.kingdom.save();
		}
		const { input } = ctx;
		// A hint follows the device while it is up: a thumb, a key or a pad press mid-line changes its caps (#426).
		if (teach.mode === 'cast' && castSpell && teach.device !== device()) teach.setCast(...castLine(castSpell));
		if (isLesson(teach.mode) && teach.device !== device()) teach.setLesson(...lessonLine(teach.mode));
		if (teach.mode === 'dash') teach.setKeys(teachKeys(ctx.settings.get().bindings, device()), device());
		if (teach.mode === 'controls') {
			teach.setKeys(teachKeys(ctx.settings.get().bindings, device()), device());
			// Not under a card or the veil: the heir doesn't act there, so nothing is tried (#479).
			if (ctx.entities.player?.controllable && cardTime < 0 && veil.hidden) {
				const m = input.move();
				if (m.x !== 0 || m.y !== 0) teach.mark('move', starting);
				// Use is ticked off by a press that reaches something (player:interact below), not by any press (#449).
				for (const step of ['attack', 'dash'] as const) if (input.held(step)) teach.mark(step, starting);
			}
		}
		if (veil.hidden) teach.update(realDt);
	}

	function spellLabel(spellId: string): string {
		const key = `spell.${spellId}`;
		const name = t(key);
		return name === key ? prettifyId(spellId) : name;
	}

	/** guardian/ (#65) ids its damageable `<roomId>:<guardianId>`; it is briefly absent at the start of the kneel. */
	function guardianBody(guardianId: string | null, roomId: string): Damageable | null {
		return guardianId ? (ctx.entities.damageables.get(`${roomId}:${guardianId}`) ?? null) : null;
	}

	/** A string that may have its own wording per guardian form (`<key>.troll`), else the plain one. */
	function byForm(key: string, form: string, params?: Record<string, string | number>): string {
		const own = `${key}.${form}`;
		const text = t(own, params);
		return text === own ? t(key, params) : text;
	}

	/** Named by form (the damageable's subkind: old stag, fawn or troll), with guardian/'s strings. */
	function guardianName(guardianId: string, roomId: string): string {
		const form = guardianBody(guardianId, roomId)?.subkind ?? (guardianId === guardian.guardianId && guardianForm ? guardianForm : guardianId);
		const key = `guardian.${form}`;
		const name = t(key);
		return name === key ? prettifyId(form) : name;
	}

	/** guardian/'s talk prompt for a guardian that can be spoken to (the troll, `<roomId>:npc:<guardianId>`). */
	function talkSpot(guardianId: string, roomId: string) {
		return ctx.entities.interactables.get(`${roomId}:npc:${guardianId}`);
	}

	/** The troll talks only while it guards, so its talk closing after being open is the fight starting, unless the heir fell or the room is going. */
	function drawParley(): void {
		if (guardian.state !== 'parley' || !guardian.guardianId) return;
		const open = talkSpot(guardian.guardianId, guardianRoom)?.enabled() ?? null;
		const heirUp = !heirDown && ctx.run.hearts > 0;
		if (parleyEnded(parleyOpen, open, heirUp)) guardian.fight();
		else if (open) parleyOpen = true;
	}

	function itemLabel(itemId: string): string {
		const key = `item.${itemId}`;
		const name = t(key);
		return name === key ? prettifyId(itemId) : name;
	}

	return {
		id: 'hud',
		init(c) {
			ctx = c;
			registerHudStrings();
			weaveInterface();
			guardian = new GuardianBar(t('hud.guardian.slay'), GUARDIAN_YIELD_SHARE);
			root.insertBefore(barks.root, root.querySelector('.hud-veil'));
			// Captions share the toast column, above the item and the note, so they never cover each other (#142).
			toasts.prepend(barks.captions);
			teach = new TeachPanel({ move: t('hud.teach.move'), attack: t('hud.teach.attack'), dash: t('hud.teach.dash'), interact: t('hud.teach.interact') });
			toasts.append(teach.root);
			root.querySelector('.hud-tl')!.append(shield.root, dash.root);
			thinnable.push({ el: shield.root, left: 0, needed: () => heartsNews > 0 }, { el: dash.root, left: 0 });
			// Under the veil, as the hearts are, so a death dims the bar with the rest of the HUD (#480).
			root.insertBefore(guardian.root, root.querySelector('.hud-veil'));
			root.append(spell.root);
			c.overlay.append(root);

			c.bus.on('generation:started', ({ generation, heirName }) => {
				itemLeft = shortLeft = spilledLeft = 0;
				shortGrab = false;
				stageOver = false;
				laterLine = null;
				spilledEl.hidden = true;
				// The line was for the heir who fell in.
				teach.dropDash();
				pouchShort.hidden = true;
				showTurn(null);
				barks.clear();
				guardian.hide();
				spell.reset();
				itemEl.hidden = true;
				closeNote();
				fallTime = -1;
				// Not reset on player:died: loot/ drops the relic inside its own player:died handler, which runs before ours.
				deathRelic.hidden = true;
				prompt = 'none';
				continueBtn.hidden = true;
				card.hidden = true;
				if (c.options.skipIntro) {
					veil.hidden = true;
					// No card to carry the chronicle: show it as a caption instead.
					if (pendingChronicle) barks.show(pendingChronicle.text, null, null, CHRONICLE_CARD_SECONDS * 1000);
					pendingChronicle = null;
					c.bus.emit('intro:finished', { generation });
					// Next frame, not inside generation/'s own emit.
					autoContinue = handoff;
					return;
				}
				showCard(generation, heirName);
			});
			c.bus.on('run:ended', () => (handoff = true));
			c.bus.on('run:started', () => {
				handoff = false;
				autoContinue = false;
				heirDown = false;
				// The first heir of a kingdom learns the controls for whatever is in their hands (#211).
				if (!controlsTaught && c.kingdom.get().generation === 1) {
					controlsTaught = true;
					teach.showControls(teachKeys(c.settings.get().bindings, device()), device());
				}
			});
			c.bus.on('player:died', () => {
				heirDown = true;
				teach.hide();
				// Bright paper over a grey world; the whole letter is on the Family tab.
				closeNote();
				deathName.textContent = t('hud.death', { heir: c.kingdom.get().heir.name });
				card.hidden = true;
				death.hidden = false;
				veil.hidden = false;
				veil.dataset.mode = 'death';
				fallTime = 0;
				drawFall();
				spoken.now(deathName.textContent);
			});
			c.bus.on('relic:dropped', ({ coins }) => {
				if (coins <= 0) return;
				(deathRelic.querySelector('span') as HTMLElement).textContent = t('hud.death.relic', { coins });
				deathRelic.hidden = false;
			});
			c.bus.on('player:damaged', ({ hearts, maxHearts }) => {
				const shake = c.settings.get().screenShake > 0;
				if (shake) bump(heartsEl, 'hud-shake');
				heartsNews = NEWS_SECONDS;
				announce(t('hud.announce.damaged', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }), lowHealth(hearts) ? 'alarm' : 'health');
			});
			c.bus.on('gift:blocked', ({ left }) => {
				shield.block();
				heartsNews = NEWS_SECONDS;
				announce(t(`hud.announce.shield.${left}`), 'news');
			});
			c.bus.on('player:healed', ({ hearts, maxHearts }) => {
				bump(heartsEl, 'hud-heal');
				announce(t('hud.announce.healed', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }), 'health');
			});
			c.bus.on('hearts:given', ({ hearts, maxHearts }) => {
				announce(t('hud.announce.given', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }), 'health');
			});
			c.bus.on('loot:banked', ({ amount, bankTotal }) => {
				if (amount > 0) announce(t('hud.announce.banked', { amount, total: bankTotal }));
			});
			c.bus.on('breakable:smashed', ({ kind }) => {
				if (kind !== 'bramble' || slice().cutBramble) return;
				slice().cutBramble = true;
				c.kingdom.save();
			});
			c.bus.on('note:shown', ({ text, author }) => {
				noteAuthor.textContent = t('hud.note.author', { author });
				noteBy = author;
				noteWords = text;
				openNote();
			});
			c.bus.on('item:granted', ({ itemId, source, stack }) => {
				// magic/ has already sent the new spell. Teach Cast when this find is what brought it (#417).
				if (!castTaught && spellNow && teachesCast(source, spellBefore, spellNow)) {
					castTaught = true;
					castSpell = spellNow;
					teach.showCast(...castLine(spellNow));
				}
				// The founder's gauntlets come with every inherited chest, and are news to the first heir only (#634).
				if (source === 'inherited-chest' && c.kingdom.get().generation > 1) return;
				// generation/'s inherited-chest grant carries no stack; magic/'s count covers it.
				const name = stackLabel(itemLabel(itemId), stack ?? stacks[itemId]);
				itemName.textContent = t('hud.item.granted', { item: name });
				// What it does, in a line, when magic/ has one (#215).
				const descKey = `item.${itemId}.desc`;
				const desc = t(descKey);
				itemDesc.textContent = desc === descKey ? '' : desc;
				itemDesc.hidden = !itemDesc.textContent;
				itemEl.hidden = false;
				bump(itemEl, 'hud-gain');
				itemLeft = ITEM_SECONDS;
				announce(itemAnnouncement(source, itemDesc.textContent ? `${name}. ${itemDesc.textContent}` : name), 'news');
			});

			// Story lines: bubbles over the speaker, captions for places, the chronicle on the card.
			c.bus.on('bark:show', ({ id, text, speaker, position, durationMs, channel, bothInSight, spare = '' }) => {
				if (channel === 'chronicle') {
					const line = { text, spare: text.endsWith(spare) ? spare : '' };
					if (cardTime >= 0 || veil.dataset.mode === 'prompt') showChronicle(line);
					else pendingChronicle = line;
				} else if (isPlaceLine(id) && ['chest', 'letter'].includes(readStage() ?? '')) {
					laterLine = { id, text, durationMs };
					c.bus.emit('bark:held', { id, waits: true });
					return;
				} else {
					// Whoever the heir turns to has the floor: the letter is in the Family tab.
					if (speaker && readStage() === 'letter') closeNote();
					barks.show(text, speaker, position, durationMs, id, bothInSight);
				}
				announce(speaker ? t('hud.announce.bark', { speaker, text }) : text);
			});
			// The picture over the door says it to the eyes (#726).
			c.bus.on('chest:passed', () => announce(t('hud.announce.chest-passed')));
			c.bus.on('cinematic:started', ({ id }) => (kneeling = id.endsWith(':kneel')));
			c.bus.on('cinematic:ended', () => (kneeling = false));
			c.bus.on('run:started', () => {
				kneeling = false;
				turned = 0;
			});
			// The river's wave sends nobody, so nothing would end the wait before the wave is over.
			c.bus.on('surprise:warned', ({ event }) => void (event === 'ambush' && (dread = Infinity)));
			// The leap out of the hedge, and then it is a fight like any other.
			c.bus.on('enemy:reinforce', () => (dread = Math.min(dread, LANDING_SECONDS)));
			for (const over of ['surprise:called-off', 'surprise:ended', 'room:exited', 'run:started'] as const) c.bus.on(over, () => (dread = 0));
			c.bus.on('bark:hide', ({ id }) => barks.hide(id));
			c.bus.on('room:exited', () => {
				barks.clear();
				// The next room's line may be up before the next frame, and is no part of this fight.
				bossFight = barks.inFight = false;
				endSaid();
				laterLine = null;
				teach.dropLesson('armour');
				teach.dropLesson('club');
				teach.dropLesson('deflect');
				closeNote();
				// What was left on the ground is back in the pouch.
				hideSpilled();
				// Sparing is walking away, so guardian/ may resolve it on this exit: let the outcome show.
				if (guardian.state !== 'resolved') guardian.hide();
			});

			// The spell glyph and its cooldown.
			c.bus.on('magic:changed', ({ mods, stacks: owned }) => {
				stacks = owned;
				spellBefore = spellNow;
				spellNow = mods.spell?.id ?? null;
				spell.setSpell(mods.spell?.id ?? null, mods.spell ? t('hud.spell.ready', { spell: spellLabel(mods.spell.id) }) : '');
			});
			c.bus.on('spell:cast', ({ spellId, cooldownMs }) => {
				castAnswered = true;
				spell.cast(c.time.elapsed, cooldownMs, spellId, t('hud.spell.ready', { spell: spellLabel(spellId) }));
			});
			// Use is learned by using something. A press under a card, or with nothing in reach, is not that:
			// it is the tap or key that passes the card, on any device (#449). Marked as the press lands, before
			// the bubble or note it raises makes the panel step aside; a press while it already waits isn't seen.
			c.bus.on('player:interact', ({ targetId }) => {
				if (targetId === null || cardTime >= 0 || !veil.hidden || !ctx.entities.player?.controllable) return;
				teach.mark('interact');
			});
			// Said once as the star comes up, not again in each room it leads through.
			c.bus.on('goal:point', ({ target }) => {
				if (target && !starUp) announce(t('hud.announce.pointer'));
				starUp = target !== null;
			});
			// The gap in the Broken lane is crossed only by a dash. The first-run panel may be long gone, so name the control then (#572).
			c.bus.on('player:fell', ({ roomId }) => {
				if (!teachesDash(roomId) || hasDashed() || teach.mode === 'dash') return;
				const keys = teachKeys(c.settings.get().bindings, device());
				teach.showDash(keys, device());
				announce(device() === 'touch' ? t('hud.announce.dash.touch') : t('hud.announce.dash', { key: capName(keys.dash[0] ?? '', 'dash') }), 'lesson', 'dash');
			});
			c.bus.on('player:dash', () => {
				// Written with the next save: nothing is worth a write in the middle of a dash.
				slice().dashedIn = c.kingdom.get().generation;
				teach.dashed();
				spoken.learned('dash');
			});
			// magic/ answers player:cast first (it runs before hud/), so no spell:cast means it was refused.
			c.bus.on('player:cast', () => {
				if (!castAnswered) spell.refused();
				castAnswered = false;
			});

			// The seal guardian: bar, yield, outcome.
			// A friendly guardian has no damageable and no fight: no bar.
			c.bus.on('guardian:encountered', ({ guardianId, roomId, disposition }) => {
				if (disposition === 'friendly') return;
				guardianRoom = roomId;
				guardianForm = guardianBody(guardianId, roomId)?.subkind ?? guardianId;
				parleyOpen = false;
				// A guardian that talks first (the troll at its toll) shows only its name until the fight starts.
				const parley = !!talkSpot(guardianId, roomId);
				dockGuardian();
				guardian.encounter(guardianId, guardianName(guardianId, roomId), { form: guardianForm, spare: byForm('hud.guardian.spare', guardianForm), parley });
			});
			// A blow or a wind-up is a fight, whatever the talk prompt says.
			const fightOn = ({ id }: { id: string }) => {
				if (guardian.guardianId && id === `${guardianRoom}:${guardian.guardianId}`) guardian.fight();
			};
			c.bus.on('enemy:hit', fightOn);
			c.bus.on('enemy:telegraph', fightOn);
			c.bus.on('guardian:yielded', ({ guardianId, position }) => {
				teach.dropLesson('club');
				if (guardianId !== guardian.guardianId) return;
				guardian.yielded();
				barks.yielded(position);
				announce(byForm('hud.announce.yielded', guardianForm, { guardian: guardianName(guardianId, guardianRoom) }), 'lesson', 'yielded');
			});
			c.bus.on('cinematic:started', () => void (guardian.held = true));
			c.bus.on('cinematic:ended', () => void (guardian.held = false));
			// "The way to the seal is open" has nothing left to say.
			c.bus.on('seal:broken', () => void (guardian.state === 'resolved' && guardian.hide()));
			c.bus.on('guardian:resolved', (resolved) => {
				const { guardianId, outcome } = resolved;
				if (guardianId !== guardian.guardianId) return;
				let text = t(`hud.guardian.${outcome}`, { guardian: guardianName(guardianId, guardianRoom) });
				// Where next: the seal this guardian keeps, while it stands. guardian/ names it from #285 on; typed loosely until that field is in core.
				const { seal } = resolved as { seal?: { id: string; broken: boolean } };
				if (outcome !== 'passed' && sealStands(seal, ctx.kingdom.get().seals)) text += ` ${t('hud.guardian.way-open')}`;
				guardian.resolved(outcome, text);
				// Slain or spared, there is nothing left to choose.
				spoken.learned('yielded');
				announce(text, 'news');
			});

			// Coins knocked out of the pouch: in a fight said here, clear of the next blow (#709), and by loot/ over the heir otherwise.
			c.bus.on('guardian:fighting', ({ on }) => void (bossFight = on));
			// The river's own surprise has a chest on its bare bed to open before the wave, so its prompt stays.
			c.bus.on('surprise:warned', ({ event }) => void (surprise = event !== 'ebb'));
			for (const over of ['surprise:called-off', 'surprise:ended', 'room:exited', 'run:started'] as const) c.bus.on(over, () => void (surprise = false));
			c.bus.on('loot:dropped', ({ sourceId, value }) => {
				if (sourceId !== 'pouch') return;
				if (!bossFight && !ctx.entities.foeUp()) {
					// loot/ says this one over the heir: the last one's words go, so there are never two.
					hideSpilled();
					return;
				}
				spilledEl.textContent = t('hud.spilled', { coins: value });
				// A number alone doesn't tell a stranger that the coins on the ground are theirs to take back. One lesson at a
				// time: with a fighting lesson up, it waits for another hit.
				const told = slice().toldToGrab ?? 0;
				const lesson = teach.mode === 'deflect' || teach.mode === 'armour';
				if ((told < GRAB_TOLD && !lesson) || shortGrab) {
					const again = shortGrab;
					shortGrab = true;
					pouchShort.textContent = t('hud.spilled.grab');
					pouchShort.hidden = false;
					shortLeft = SPILLED_SECONDS;
					// Not seen for somebody standing under it, it waits for another hit.
					if (coversBody(pouchShort)) hideShort();
					else if (!again) slice().toldToGrab = told + 1;
				}
				// Off and on again, so a second hit while it is up plays the rise too.
				spilledEl.hidden = true;
				void spilledEl.offsetWidth;
				spilledEl.hidden = false;
				spilledLeft = SPILLED_SECONDS;
				announce(t(value === 1 ? 'hud.announce.spilled.one' : 'hud.announce.spilled', { coins: value }));
			});

			// Coins leaving the pouch (the troll's toll): the count pops; a refusal says what it needed.
			c.bus.on('pouch:spent', ({ coins, pouch }) => {
				hideShort();
				bump(pouchEl, 'hud-spend');
				announce(t('hud.announce.spent', { coins, pouch }));
			});
			c.bus.on('pouch:refused', ({ coins, pouch }) => {
				shortGrab = false;
				pouchShort.textContent = t('hud.toll.needed', { coins });
				pouchShort.hidden = false;
				shortLeft = SHORT_SECONDS;
				if (c.settings.get().screenShake > 0) bump(pouchEl, 'hud-shake');
				announce(t('hud.announce.refused', { coins, pouch }));
			});

			// Deflect is a new verb (#34 F2, F5): say how at the first perched caster, until the family has done it.
			c.bus.on('enemy:spawned', ({ id, kind, roomId }) => {
				const { generation } = c.kingdom.get();
				if (kind !== 'caster' || !isPerchedCaster(id, roomId) || !wantsDeflectHint(lessons(), generation)) return;
				// Already up and waiting behind a note or a bubble: one hint, however many casters.
				if (lessonUnseen === 'deflect' && teach.mode === 'deflect') return;
				showLesson('deflect');
			});
			c.bus.on('projectile:deflected', () => {
				const known = lessons();
				if (known.deflected) return;
				known.deflected = true;
				lessonLearned('deflect');
			});
			// A tank shrugs a sword off, so say what doesn't (#570). As it gets up, not as the room fills: asleep, it is only a wreck.
			c.bus.on('enemy:woke', ({ kind }) => {
				if (kind !== 'tank' || armourLessons().broken || teach.mode === 'armour') return;
				showLesson('armour');
			});
			// Beaten some other way, with its boat still on.
			c.bus.on('enemy:died', ({ kind }) => {
				if (kind === 'tank') teach.dropLesson('armour');
			});
			c.bus.on('enemy:armour-broken', () => {
				const known = armourLessons();
				if (known.broken) return;
				known.broken = true;
				lessonLearned('armour');
			});

			// Old Tollan's hide turns nearly every blow, and nothing else says when it doesn't (#748).
			c.bus.on('guardian:struck', ({ guardianId, open }) => {
				if (guardianId !== 'troll') return;
				const known = clubLessons();
				const { generation } = c.kingdom.get();
				if (open) {
					if (known.struck === generation) return;
					known.struck = generation;
					lessonLearned('club');
				} else if (++turned >= CLUB_HINT_BLOWS && teach.mode !== 'club' && wantsClubHint(known, generation)) showLesson('club');
			});

			// The river's turn: generation/ sends it just after generation:started, while the card is up.
			c.bus.on('region:event', ({ area, kind }) => {
				if (area !== 'river' || veil.hidden || (cardTime < 0 && veil.dataset.mode !== 'prompt')) return;
				showTurn(kind);
				// As long as a card with a chronicle line, so the mark can be taken in.
				cardSeconds = Math.max(cardSeconds, CHRONICLE_CARD_SECONDS);
			});

			continueBtn.style.pointerEvents = 'auto';
			continueBtn.addEventListener('click', confirm);
			// Space is Dash: stop the focused button turning it into a click. Enter held from the card repeats, and each
			// repeat would click it too (#600).
			const notAPress = (e: KeyboardEvent) => {
				if (e.code === 'Space' || e.repeat) e.preventDefault();
			};
			continueBtn.addEventListener('keydown', notAPress);
			continueBtn.addEventListener('keyup', notAPress);
			const remeasure = () => {
				barks.remeasure();
				promptSize = null;
				// Next frame, once the new size has reached the overlay.
				requestAnimationFrame(dockGuardian);
			};
			c.bus.on('settings:changed', ({ changed }) => changed.includes('textScale') && remeasure());
			// The faces can land after the first words are up (#580), and what was measured in the fallback is then the wrong size.
			void document.fonts?.ready.then(remeasure);
			window.addEventListener('resize', dockGuardian);
			c.bus.on('audio:waiting', ({ waiting }) => (soundWaiting = waiting));
			c.bus.on('game:paused', () => (paused = true));
			c.bus.on('game:resumed', () => (paused = false));

			c.debug.expose('hud', () => ({
				hearts: lastHearts,
				pouch: lastPouch,
				card: cardTime >= 0,
				cardsShown,
				soundHint: cardSound.hidden ? null : cardSound.textContent,
				prompt,
				// On touch the cap is a glyph with no text: the verb alone.
				interact: interactEl.hidden ? null : [interactKey.textContent, interactVerb.textContent].filter((part) => part).join(' '),
				death: !death.hidden,
				note: noteEl.hidden ? null : noteWords,
				noteWaits,
				noteLeft,
				doorstep: stage,
				// The heir and the room's enemies on screen, which the note keeps off (#634).
				bodies: bodyBoxes(ctx.overlay.getBoundingClientRect()),
				item: itemEl.hidden ? null : itemName.textContent,
				itemDesc: itemEl.hidden || itemDesc.hidden ? null : itemDesc.textContent,
				barks: barks.lines(),
				chronicle: chronicleEl.hidden ? null : chronicleEl.textContent,
				spell: { state: spell.state, left: spell.left },
				teach: { mode: teach.mode, text: teach.text, tried: teach.tried, held: teach.held, left: teach.secondsLeft, at: lessonPlace.at, shown: lessonPlace.shown },
				guardian: { state: guardian.state, share: guardian.share, form: guardianForm },
				dash: { left: dash.left, max: dash.max },
				turn: turnEl.hidden ? null : turnEl.dataset.kind,
				pouchShort: pouchShort.hidden ? null : pouchShort.textContent,
			}));
		},
		frame(_alpha, realDt) {
			spoken.update(realDt);
			if (ctx.time.fall.drained !== drained) root.style.setProperty('--drained', (drained = ctx.time.fall.drained).toFixed(3));
			drawHearts();
			drawPouch();
			drawBank();
			drawGeneration();
			drawInteract(realDt);
			fitCard();
			drawSpellKey();
			drawCaptions();
			drawTeach(realDt);
			shield.update(ctx.kingdom.get().gift, (left) => t(['hud.shield.none', 'hud.shield.one'][left] ?? 'hud.shield', { left }));
			dash.update(ctx.entities.player?.dashCharges ?? null, (left, max) => t('hud.dash.label', { left, max }));
			drawParley();
			const rect = ctx.overlay.getBoundingClientRect();
			if (spell.update(ctx.time.elapsed)) announce(t('hud.spell.ready', { spell: spellLabel(spell.root.dataset.spell ?? '') }));
			// Buttons only: holding a direction must not stop an Interact press from skipping the card.
			const confirmHeld = CONFIRM_ACTIONS.some((a) => ctx.input.held(a));
			// A new press, never a key still held: one that skipped the card doesn't answer the prompt after it, and one made
			// before the prompt's first frame does (#600).
			const pressed = CONFIRM_ACTIONS.some((a) => ctx.input.pressedThisFrame(a));
			const padHeld = padConfirmHeld();
			const padPressed = padHeld && !padConfirmWasHeld;
			padConfirmWasHeld = padHeld;
			const wasSlow = lastFrameSlow;
			lastFrameSlow = realDt > CARD_HITCH_SECONDS;
			if (paused) return;
			if (autoContinue) {
				autoContinue = false;
				emitContinue();
			}
			if (fallTime >= 0) {
				fallTime += realDt;
				drawFall();
				if (fallTime >= CARD_SKIP_AFTER && (pressed || padPressed)) {
					fallTime = -1;
					ctx.bus.emit('heir:hurried', {});
				}
			}
			if (prompt === 'shown') {
				promptTime += realDt;
				// The cap follows the device in hand.
				drawContinue();
				if (pressed || (padPressed && promptTime >= PAD_CONFIRM_LOCK_SECONDS)) confirm();
			}
			if (prompt === 'confirmed' && !confirmHeld && !padHeld) emitContinue();
			if (cardTime >= 0) {
				cardTime += cardFrameSeconds(realDt, wasSlow);
				// The frame the hint appears holds the card: Y or B bringing the pad in would otherwise skip it unseen.
				const hintAppeared = drawSoundHint();
				if (!hintAppeared && (cardTime >= cardSeconds || (pressed && cardTime >= CARD_SKIP_AFTER))) finishCard();
			}
			if (!noteEl.hidden) {
				if ((noteLeft -= realDt) <= 0) closeNote();
				else placeNote(realDt);
			}
			if (itemLeft > 0 && (itemLeft -= realDt) <= 0) {
				itemEl.hidden = true;
				if (noteWaits) openNote();
				// A place line that waited for it takes the column now, not after a frame of the panel.
				drawCaptions();
				holdTeach();
			}
			if (shortLeft > 0 && ((shortLeft -= realDt) <= 0 || (shortGrab && coversBody(pouchShort)))) hideShort();
			if (spilledLeft > 0 && (spilledLeft -= realDt) <= 0) spilledEl.hidden = true;
			placeSaid(realDt);
			drawDoorstep();
			thinCorners(realDt, rect);
			// hud.css hides the toast column under a card or the Continue prompt: place lines keep their time for after.
			barks.captionsHeld = barks.captions.hidden || said?.slot === null || (!veil.hidden && (veil.dataset.mode === 'card' || veil.dataset.mode === 'prompt'));
			// The guardian's name and bar at top centre are kept clear as boxes, not as a line across the whole screen: beside a
			// speaker at the screen's side a bubble may rise past them, which a phone at 200% text needs the room for (#477).
			const named = guardianAtTop();
			const clear = `.hud-tl, .hud-tr, [data-keep-clear="true"]${named ? `, ${named}` : ''}`;
			barks.update(realDt, ctx.camera, rect.width, rect.height, 0, () => cornerBoxes(rect, '.hud-interact')[0] ?? null, () => cornerBoxes(rect, clear), () => cornerBoxes(rect, '[data-keep-clear="above"]'), () => (named ? cornerBoxes(rect, named) : []), () => cornerBoxes(rect, '.hud-item, .hud-toasts > .hud-guardian'), (at) => {
				const who = at ?? ctx.entities.player?.position;
				return who ? bodyBox(who, 0.4, rect) : null;
			}, () => [...noteCorners(rect), ...(named ? cornerBoxes(rect, named) : [])], () => cornerBoxes(rect, ".hud-toasts > .hud-guardian[data-state='yield'] .hud-guardian-choice"));
			guardian.update(realDt, guardianBody(guardian.guardianId, guardianRoom));
		},
		dispose() {
			window.removeEventListener('resize', dockGuardian);
			cornerSizes?.disconnect();
			root.remove();
		},
	};
}
