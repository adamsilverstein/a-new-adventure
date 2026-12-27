import type { GuardianOutcome } from '@core/types';
import { healthShare } from './model';

const icon = (body: string, className: string) =>
	`<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
/** A bowed head under antlers: the guardian kneels. */
const KNEEL = icon('<path d="M6 2v4l3 3M3 5l3 1M18 2v4l-3 3M21 5l-3 1"/><path class="hud-solid" d="M8.5 10h7l-1.5 8.5L12 21l-2-2.5z"/>', 'hud-kneel');
/** A heavy head with wide ears, sunk between its shoulders: the troll sits down. */
const SIT = icon('<path d="M3 21c0-4 3-6.5 9-6.5s9 2.5 9 6.5"/><path d="M5.5 8 2 6.5l1.5 5M18.5 8 22 6.5l-1.5 5"/><path class="hud-solid" d="M7 6.5h10l1.5 5.5L16 16H8l-2.5-4z"/>', 'hud-kneel');
/** Kneel icon per guardian form; anything else kneels like the stag. */
const KNEELS: Record<string, string> = { troll: SIT };
/** Footsteps leading out: leave the glade to spare. */
const WALK = icon('<path d="M3 12h13M11 6l6 6-6 6"/><path d="M20 4v16"/>', 'hud-walk');
/** A blade: strike to slay. */
const STRIKE = icon('<path d="M20 3l-1.5 5.5L9 18l-3-3 9.5-9.5zM7.5 16.5 4 20M5 14l5 5"/>', 'hud-strike');

export type GuardianBarState = 'hidden' | 'parley' | 'fight' | 'yield' | 'resolved';

/** Seconds the outcome stays up after the encounter ends. A spare resolves on the room change, so it needs long enough to read there. */
const OUTCOME_SECONDS = 4.5;

/**
 * The guardian's health bar (#73): top centre, with a notch where it yields.
 * When it yields the bar turns hatched with a dashed frame and two hints
 * appear, a kneeling stag and "leave the glade to spare" beside "strike to slay",
 * each with its own icon, so the choice reads by shape before colour.
 * A guardian that can be talked to first (the troll at its toll, #286) shows
 * only its name until the fight starts.
 */
export class GuardianBar {
	readonly root = document.createElement('div');
	private readonly name: HTMLElement;
	private readonly fill: HTMLElement;
	private readonly outcome: HTMLElement;
	private readonly kneel: HTMLElement;
	private readonly spare: HTMLElement;
	guardianId: string | null = null;
	state: GuardianBarState = 'hidden';
	share = 1;
	private outcomeLeft = 0;
	/** A shot has the HUD put away: the outcome's time to be read starts after it. */
	held = false;

	constructor(slay: string, yieldShare: number) {
		this.root.className = 'hud-guardian';
		this.root.hidden = true;
		this.root.innerHTML = `
			<p class="hud-guardian-name"></p>
			<div class="hud-guardian-bar" role="meter" aria-valuemin="0" aria-valuemax="100">
				<div class="hud-guardian-fill"></div>
				<div class="hud-guardian-notch"></div>
			</div>
			<div class="hud-guardian-yield">
				<span class="hud-guardian-kneel">${KNEEL}</span>
				<span class="hud-guardian-choice" data-choice="spare">${WALK}<span></span></span>
				<span class="hud-guardian-choice" data-choice="slay">${STRIKE}<span></span></span>
			</div>
			<p class="hud-guardian-outcome"></p>`;
		this.name = this.root.querySelector('.hud-guardian-name') as HTMLElement;
		this.fill = this.root.querySelector('.hud-guardian-fill') as HTMLElement;
		this.outcome = this.root.querySelector('.hud-guardian-outcome') as HTMLElement;
		this.kneel = this.root.querySelector('.hud-guardian-kneel') as HTMLElement;
		this.spare = this.root.querySelector('[data-choice="spare"] span') as HTMLElement;
		(this.root.querySelector('[data-choice="slay"] span') as HTMLElement).textContent = slay;
		this.root.style.setProperty('--notch', String(yieldShare));
	}

	/** `form` picks the kneel icon, `spare` says how this guardian is spared; `parley` holds the bar back until `fight()`. */
	encounter(guardianId: string, name: string, opts: { form: string; spare: string; parley: boolean }): void {
		this.guardianId = guardianId;
		this.name.textContent = name;
		this.root.querySelector('.hud-guardian-bar')!.setAttribute('aria-label', name);
		this.root.dataset.form = opts.form;
		this.kneel.innerHTML = KNEELS[opts.form] ?? KNEEL;
		this.spare.textContent = opts.spare;
		this.share = 1;
		this.setState(opts.parley ? 'parley' : 'fight');
	}

	/** The talking is over: show the health bar. */
	fight(): void {
		if (this.state === 'parley') this.setState('fight');
	}

	yielded(): void {
		if (this.state === 'fight' || this.state === 'parley') this.setState('yield');
	}

	resolved(outcome: GuardianOutcome, text: string): void {
		if (this.state === 'hidden') return;
		this.outcome.textContent = text;
		this.root.dataset.outcome = outcome;
		this.outcomeLeft = OUTCOME_SECONDS;
		this.setState('resolved');
	}

	hide(): void {
		this.held = false;
		this.guardianId = null;
		this.setState('hidden');
	}

	/** `health` is null while the guardian has no damageable (mid-kneel): keep the last share. */
	update(realDt: number, health: { health: number; maxHealth: number } | null): void {
		if (this.state === 'hidden') return;
		if (health) this.share = healthShare(health.health, health.maxHealth);
		this.fill.style.setProperty('--share', this.share.toFixed(3));
		this.root.querySelector('.hud-guardian-bar')!.setAttribute('aria-valuenow', String(Math.round(this.share * 100)));
		if (this.state === 'resolved' && !this.held && (this.outcomeLeft -= realDt) <= 0) this.hide();
	}

	private setState(state: GuardianBarState): void {
		this.state = state;
		this.root.dataset.state = state;
		this.root.hidden = state === 'hidden';
	}
}
