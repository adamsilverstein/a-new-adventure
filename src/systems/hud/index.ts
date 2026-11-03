import type { GameContext, GameSystem } from '@core/context';
import type { Damageable } from '@core/entities';
import { Vector3 } from 'three';
import { t } from '@core/strings';
import { BarkLayer } from './barks';
import { GuardianBar } from './guardian';
import { bindingGlyph, CARD_HITCH_SECONDS, cardFrameSeconds, formatHearts, heartCaps, heartFills, keyboardGlyph, nearestInteractable, pouchState, prettifyId, stackLabel } from './model';
import { SpellSlot } from './spell';
import { TeachPanel, teachKeys, type TeachDevice } from './teach';
import { registerHudStrings } from './strings';
import './hud.css';

/** Generation card length. With generation/'s 2 s death delay the handoff stays well under 10 s. */
const CARD_SECONDS = 2;
/** Interact skips the card after this, so a held button from the last life doesn't. */
const CARD_SKIP_AFTER = 0.5;
const NOTE_SECONDS = 7;
const ITEM_SECONDS = 5;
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
/** Card length when it carries a chronicle line, so the line can be read before it goes. */
const CHRONICLE_CARD_SECONDS = 3.5;
/** Guardian health share where it yields (guardian/ #65); the bar marks it with a notch. */
const GUARDIAN_YIELD_SHARE = 0.2;

const HEART_PATH = 'M12 21s-7.5-4.6-9.6-9.4C.9 8.2 3 4.5 6.6 4.5c2.2 0 3.6 1.3 5.4 3.3 1.8-2 3.2-3.3 5.4-3.3 3.6 0 5.7 3.7 4.2 7.1C19.5 16.4 12 21 12 21z';
const BAG_PATH = 'M9 3h6l-1.6 3.2C18 7.6 21 11.6 21 15.6 21 19.4 17.4 21 12 21s-9-1.6-9-5.4c0-4 3-8 7.6-9.4z';
const HOUSE_PATH = 'M3 11 12 3l9 8v10h-6v-6H9v6H3z';
const CROWN_PATH = 'M3 18 2 7l5.5 4L12 4l4.5 7L22 7l-1 11z';

const svg = (path: string, className: string) =>
	`<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;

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
				<div class="hud-pouch" role="img" data-tier="0">${svg(BAG_PATH, 'hud-bag')}<span class="hud-pouch-count">0</span></div>
				<div class="hud-bank" role="img">${svg(HOUSE_PATH, 'hud-house')}<span class="hud-bank-count">0</span></div>
			</div>
		</div>
		<div class="hud-tr" role="img">${svg(CROWN_PATH, 'hud-crown')}<span class="hud-gen"></span><span class="hud-heir"></span></div>
		<div class="hud-toasts">
			<div class="hud-item" hidden>${svg('M12 2l2.9 6.9L22 9.6l-5.4 4.8L18.2 22 12 18.3 5.8 22l1.6-7.6L2 9.6l7.1-.7z', 'hud-star')}<span class="hud-item-text"><span class="hud-item-name"></span><span class="hud-item-desc" hidden></span></span></div>
			<figure class="hud-note" id="hud-note" hidden><blockquote class="hud-note-text"></blockquote><figcaption class="hud-note-author"></figcaption></figure>
		</div>
		<div class="hud-veil" hidden>
			<div class="hud-death" hidden><p class="hud-death-name"></p><p class="hud-death-relic" hidden>${svg(BAG_PATH, 'hud-bag')}<span></span></p></div>
			<div class="hud-card" id="generation-card" hidden><p class="hud-card-gen"></p><p class="hud-card-heir"></p></div>
			<p class="hud-chronicle" hidden></p>
			<button type="button" class="hud-continue" id="hud-continue" hidden></button>
		</div>
		<div class="hud-interact" id="hud-interact" hidden><kbd class="hud-interact-key"></kbd><span class="hud-interact-verb"></span></div>
		<p class="hud-live" aria-live="polite" aria-atomic="true"></p>`;
	const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as T;
	const heartsEl = $('.hud-hearts');
	const pouchEl = $('.hud-pouch');
	const pouchCount = $('.hud-pouch-count');
	const bankEl = $('.hud-bank');
	const bankCount = $('.hud-bank-count');
	const genBox = $('.hud-tr');
	const genEl = $('.hud-gen');
	const heirEl = $('.hud-heir');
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
	const live = $('.hud-live');
	const continueBtn = $<HTMLButtonElement>('.hud-continue');
	const interactEl = $('.hud-interact');
	const interactKey = $('.hud-interact-key');
	const interactVerb = $('.hud-interact-verb');
	const chronicleEl = $('.hud-chronicle');
	const projected = new Vector3();
	const barks = new BarkLayer();
	const spell = new SpellSlot();
	let guardian: GuardianBar;
	let teach: TeachPanel;
	/** The first-run controls and the Cast line each show once per page load. */
	let controlsTaught = false;
	let castTaught = false;
	/** The chronicle line for the coming card. story/ sends it just before generation:started reaches us. */
	let pendingChronicle: string | null = null;
	let cardSeconds = CARD_SECONDS;
	/** A spell:cast answered the Cast press now being handled; without one, magic/ refused it. */
	let castAnswered = false;
	/** Copies owned per item, from the latest magic:changed. magic/ sends it before hud/ hears the item:granted. */
	let stacks: Record<string, number> = {};
	/** Room of the guardian on the bar. */
	let guardianRoom = '';

	let lastHearts = '';
	let lastPouch = '';
	let lastBank = -1;
	let lastGen = '';
	/** Seconds left on each timed element; card counts up so the skip window can be checked. */
	let cardTime = -1;
	let noteLeft = 0;
	let itemLeft = 0;
	let anyWasHeld = false;
	/** Cards shown so far, for tests: the card itself may be gone before a slow runner looks. */
	let cardsShown = 0;
	/** Whether the last frame ran long: a run of slow frames is a slow machine, not a hitch. */
	let lastFrameSlow = false;
	/**
	 * The "Continue as <heir>" prompt. `confirmed` waits for the confirming
	 * press to be released before emitting run:continue, so it never reaches
	 * the heir that run:started makes controllable.
	 */
	let prompt: 'none' | 'shown' | 'confirmed' = 'none';
	let confirmWasHeld = false;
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

	function announce(text: string): void {
		// Clear first so repeating the same sentence is still read.
		live.textContent = '';
		requestAnimationFrame(() => (live.textContent = text));
	}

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
		lastHearts = key;
		if (heartsEl.children.length !== fills.length) {
			heartsEl.innerHTML = fills.map(() => `<span class="hud-heart">${svg(HEART_PATH, 'hud-heart-empty')}${svg(HEART_PATH, 'hud-heart-full')}</span>`).join('');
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

	function showChronicle(text: string | null): void {
		chronicleEl.textContent = text ?? '';
		chronicleEl.hidden = !text;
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
		announce(t('hud.generation.label', { generation, heir }));
	}

	function finishCard(): void {
		cardTime = -1;
		card.hidden = true;
		ctx.bus.emit('intro:finished', { generation: ctx.kingdom.get().generation });
		// The chronicle line stays under the Continue prompt, where there's time to read it.
		if (handoff) showPrompt();
		else {
			veil.hidden = true;
			showChronicle(null);
		}
	}

	function showPrompt(): void {
		const play = document.createElement('span');
		play.className = 'hud-continue-play';
		play.setAttribute('aria-hidden', 'true');
		continueBtn.replaceChildren(play, t('hud.continue', { heir: ctx.kingdom.get().heir.name }));
		continueBtn.hidden = false;
		veil.hidden = false;
		veil.dataset.mode = 'prompt';
		prompt = 'shown';
		// Only a fresh press confirms, not one still held from skipping the card.
		confirmWasHeld = true;
		padConfirmWasHeld = true;
		promptTime = 0;
		continueBtn.focus({ focusVisible: true } as FocusOptions);
	}

	function confirm(): void {
		if (prompt !== 'shown') return;
		prompt = 'confirmed';
		continueBtn.hidden = true;
		veil.hidden = true;
		showChronicle(null);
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

	/**
	 * Interact prompt: a key glyph and verb over the interactable player/ would
	 * use, so a stranger learns that chests and the bank need Interact.
	 */
	function drawInteract(): void {
		const player = ctx.entities.player;
		const target = player?.controllable && veil.hidden ? nearestInteractable(ctx.entities.interactables.all(), player.position) : null;
		if (!target) {
			if (lastInteract) {
				lastInteract = '';
				interactEl.hidden = true;
			}
			return;
		}
		const bindings = ctx.settings.get().bindings;
		const device = ctx.input.device;
		const glyph = device === 'gamepad' ? bindingGlyph(bindings.gamepad.interact[0] ?? 3) : keyboardGlyph(bindings.keyboard.interact);
		const key = `${target.id}|${device}|${glyph}`;
		if (key !== lastInteract) {
			lastInteract = key;
			interactKey.textContent = glyph;
			interactKey.dataset.device = device;
			interactVerb.textContent = t(target.prompt);
			interactEl.dataset.labelled = String(!!target.labelled);
			interactEl.hidden = false;
			announce(t('hud.interact', { key: glyph, verb: t(target.prompt).toLowerCase() }));
		}
		const p = target.position();
		projected.set(p.x, (p as { y?: number }).y ?? 0, p.z);
		projected.y += PROMPT_HEIGHT;
		projected.project(ctx.camera);
		const rect = ctx.overlay.getBoundingClientRect();
		interactEl.style.translate = `${((projected.x + 1) / 2) * rect.width}px ${((1 - projected.y) / 2) * rect.height}px`;
	}

	const device = (): TeachDevice => ctx.input.device;

	/** The Cast binding for the active device. */
	function castGlyph(): string {
		const bindings = ctx.settings.get().bindings;
		return device() === 'gamepad' ? bindingGlyph(bindings.gamepad.cast[0] ?? 4) : keyboardGlyph(bindings.keyboard.cast);
	}

	/** The Cast binding for the active device, shown on the spell glyph. */
	function drawSpellKey(): void {
		if (spell.state === 'none') return;
		spell.setKey(castGlyph(), device());
	}

	/** First-run controls: follow the device, tick off what the heir tries, and count down while playing. */
	function drawTeach(realDt: number): void {
		if (teach.mode === 'none' || paused) return;
		const { input } = ctx;
		if (teach.mode === 'controls') {
			teach.setKeys(teachKeys(ctx.settings.get().bindings, device()), device());
			if (ctx.entities.player?.controllable) {
				const m = input.move();
				if (m.x !== 0 || m.y !== 0) teach.mark('move');
				for (const step of ['attack', 'dash', 'interact'] as const) if (input.held(step)) teach.mark(step);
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

	/** Named by form (the damageable's subkind: old stag or fawn), with guardian/'s strings. */
	function guardianName(guardianId: string, roomId: string): string {
		const form = guardianBody(guardianId, roomId)?.subkind ?? guardianId;
		const key = `guardian.${form}`;
		const name = t(key);
		return name === key ? prettifyId(form) : name;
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
			guardian = new GuardianBar({ spare: t('hud.guardian.spare'), slay: t('hud.guardian.slay') }, GUARDIAN_YIELD_SHARE);
			root.insertBefore(barks.root, root.querySelector('.hud-veil'));
			// Captions share the toast column, above the item and the note, so they never cover each other (#142).
			root.querySelector('.hud-toasts')!.prepend(barks.captions);
			teach = new TeachPanel({ move: t('hud.teach.move'), attack: t('hud.teach.attack'), dash: t('hud.teach.dash'), interact: t('hud.teach.interact') });
			root.querySelector('.hud-toasts')!.append(teach.root);
			root.append(spell.root, guardian.root);
			c.overlay.append(root);

			c.bus.on('generation:started', ({ generation, heirName }) => {
				noteLeft = itemLeft = 0;
				barks.clear();
				guardian.hide();
				spell.reset();
				noteEl.hidden = itemEl.hidden = true;
				// Not reset on player:died: loot/ drops the relic inside its own player:died handler, which runs before ours.
				deathRelic.hidden = true;
				prompt = 'none';
				continueBtn.hidden = true;
				if (c.options.skipIntro) {
					veil.hidden = true;
					// No card to carry the chronicle: show it as a caption instead.
					if (pendingChronicle) barks.show(pendingChronicle, null, null, CHRONICLE_CARD_SECONDS * 1000);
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
				// The first heir of a kingdom learns the controls for whatever is in their hands (#211).
				if (!controlsTaught && c.kingdom.get().generation === 1) {
					controlsTaught = true;
					teach.showControls(teachKeys(c.settings.get().bindings, device()), device());
				}
			});
			c.bus.on('player:died', () => {
				teach.hide();
				deathName.textContent = t('hud.death', { heir: c.kingdom.get().heir.name });
				card.hidden = true;
				death.hidden = false;
				veil.hidden = false;
				veil.dataset.mode = 'death';
				announce(deathName.textContent);
			});
			c.bus.on('relic:dropped', ({ coins }) => {
				if (coins <= 0) return;
				(deathRelic.querySelector('span') as HTMLElement).textContent = t('hud.death.relic', { coins });
				deathRelic.hidden = false;
			});
			c.bus.on('player:damaged', ({ hearts, maxHearts }) => {
				const shake = c.settings.get().screenShake > 0;
				if (shake) bump(heartsEl, 'hud-shake');
				announce(t('hud.announce.damaged', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }));
			});
			c.bus.on('player:healed', ({ hearts, maxHearts }) => {
				bump(heartsEl, 'hud-heal');
				announce(t('hud.announce.healed', { hearts: formatHearts(hearts), max: formatHearts(maxHearts) }));
			});
			c.bus.on('loot:banked', ({ amount, bankTotal }) => {
				if (amount > 0) announce(t('hud.announce.banked', { amount, total: bankTotal }));
			});
			c.bus.on('note:shown', ({ text, author }) => {
				noteText.textContent = text;
				noteAuthor.textContent = t('hud.note.author', { author });
				noteEl.hidden = false;
				noteLeft = Math.max(NOTE_SECONDS, text.split(/\s+/).length * 0.35);
				announce(t('hud.announce.note', { author, text }));
			});
			c.bus.on('item:granted', ({ itemId, stack }) => {
				// magic/ has already sent the new spell, so the slot knows it. Teach Cast the first time there is one.
				const spellId = spell.root.dataset.spell;
				if (!castTaught && spell.state !== 'none' && spellId) {
					castTaught = true;
					teach.showCast(t('hud.teach.cast', { spell: spellLabel(spellId), key: castGlyph() }));
				}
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
				announce(t('hud.announce.item', { item: itemDesc.textContent ? `${name}. ${itemDesc.textContent}` : name }));
			});

			// Story lines: bubbles over the speaker, captions for places, the chronicle on the card.
			c.bus.on('bark:show', ({ text, speaker, position, durationMs, channel }) => {
				if (channel === 'chronicle') {
					if (cardTime >= 0 || veil.dataset.mode === 'prompt') showChronicle(text);
					else pendingChronicle = text;
				} else barks.show(text, speaker, position, durationMs);
				announce(speaker ? t('hud.announce.bark', { speaker, text }) : text);
			});
			c.bus.on('room:exited', () => {
				barks.clear();
				// Sparing is walking away, so guardian/ may resolve it on this exit: let the outcome show.
				if (guardian.state !== 'resolved') guardian.hide();
			});

			// The spell glyph and its cooldown.
			c.bus.on('magic:changed', ({ mods, stacks: owned }) => {
				stacks = owned;
				spell.setSpell(mods.spell?.id ?? null, mods.spell ? t('hud.spell.ready', { spell: spellLabel(mods.spell.id) }) : '');
			});
			c.bus.on('spell:cast', ({ spellId, cooldownMs }) => {
				castAnswered = true;
				spell.cast(c.time.elapsed, cooldownMs, spellId, t('hud.spell.ready', { spell: spellLabel(spellId) }));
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
				guardian.encounter(guardianId, guardianName(guardianId, roomId));
			});
			c.bus.on('guardian:yielded', ({ guardianId }) => {
				if (guardianId !== guardian.guardianId) return;
				guardian.yielded();
				announce(t('hud.announce.yielded', { guardian: guardianName(guardianId, guardianRoom) }));
			});
			c.bus.on('guardian:resolved', ({ guardianId, outcome }) => {
				if (guardianId !== guardian.guardianId) return;
				let text = t(`hud.guardian.${outcome}`, { guardian: guardianName(guardianId, guardianRoom) });
				// Once an earlier heir broke the seal there is no way to open: the M2 forest has the one seal.
				const sealStands = !Object.values(ctx.kingdom.get().seals).some((s) => s.broken);
				if (outcome !== 'passed' && sealStands) text += ` ${t('hud.guardian.way-open')}`;
				guardian.resolved(outcome, text);
				announce(text);
			});

			continueBtn.style.pointerEvents = 'auto';
			continueBtn.addEventListener('click', confirm);
			// Space is Dash: stop the focused button turning it into a click.
			const noSpace = (e: KeyboardEvent) => {
				if (e.code === 'Space') e.preventDefault();
			};
			continueBtn.addEventListener('keydown', noSpace);
			continueBtn.addEventListener('keyup', noSpace);
			c.bus.on('settings:changed', ({ changed }) => {
				if (changed.includes('textScale')) barks.remeasure();
			});
			c.bus.on('game:paused', () => (paused = true));
			c.bus.on('game:resumed', () => (paused = false));

			c.debug.expose('hud', () => ({
				hearts: lastHearts,
				pouch: lastPouch,
				card: !card.hidden,
				cardsShown,
				prompt,
				interact: interactEl.hidden ? null : `${interactKey.textContent} ${interactVerb.textContent}`,
				death: !death.hidden,
				note: noteEl.hidden ? null : noteText.textContent,
				item: itemEl.hidden ? null : itemName.textContent,
				itemDesc: itemEl.hidden || itemDesc.hidden ? null : itemDesc.textContent,
				barks: barks.lines(),
				chronicle: chronicleEl.hidden ? null : chronicleEl.textContent,
				spell: { state: spell.state, left: spell.left },
				teach: { mode: teach.mode, text: teach.text, tried: teach.tried },
				guardian: { state: guardian.state, share: guardian.share },
			}));
		},
		frame(_alpha, realDt) {
			drawHearts();
			drawPouch();
			drawBank();
			drawGeneration();
			drawInteract();
			drawSpellKey();
			drawTeach(realDt);
			const rect = ctx.overlay.getBoundingClientRect();
			if (spell.update(ctx.time.elapsed)) announce(t('hud.spell.ready', { spell: spellLabel(spell.root.dataset.spell ?? '') }));
			// Buttons only: holding a direction must not stop an Interact press from skipping the card.
			const confirmHeld = CONFIRM_ACTIONS.some((a) => ctx.input.held(a));
			const pressed = confirmHeld && !anyWasHeld;
			anyWasHeld = confirmHeld;
			const confirmPressed = confirmHeld && !confirmWasHeld;
			confirmWasHeld = confirmHeld;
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
			if (prompt === 'shown') {
				promptTime += realDt;
				if (confirmPressed || (padPressed && promptTime >= PAD_CONFIRM_LOCK_SECONDS)) confirm();
			}
			if (prompt === 'confirmed' && !confirmHeld && !padHeld) emitContinue();
			if (cardTime >= 0) {
				cardTime += cardFrameSeconds(realDt, wasSlow);
				if (cardTime >= cardSeconds || (pressed && cardTime >= CARD_SKIP_AFTER)) finishCard();
			}
			if (noteLeft > 0 && (noteLeft -= realDt) <= 0) noteEl.hidden = true;
			if (itemLeft > 0 && (itemLeft -= realDt) <= 0) itemEl.hidden = true;
			const top = guardian.root.hidden ? 0 : guardian.root.getBoundingClientRect().bottom - rect.top;
			barks.update(realDt, ctx.camera, rect.width, rect.height, top, !interactEl.hidden);
			guardian.update(realDt, guardianBody(guardian.guardianId, guardianRoom));
		},
		dispose() {
			root.remove();
		},
	};
}
