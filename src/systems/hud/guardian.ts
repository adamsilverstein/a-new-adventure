import type { GuardianOutcome } from '@core/types';
import { healthShare } from './model';

const icon = (body: string, className: string) =>
	`<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
/** A bowed head under antlers: the guardian kneels. */
const KNEEL = icon('<path d="M6 2v4l3 3M3 5l3 1M18 2v4l-3 3M21 5l-3 1"/><path class="hud-solid" d="M8.5 10h7l-1.5 8.5L12 21l-2-2.5z"/>', 'hud-kneel');
/** Footsteps leading out: walk away to spare. */
const WALK = icon('<path d="M3 12h13M11 6l6 6-6 6"/><path d="M20 4v16"/>', 'hud-walk');
/** A blade: strike to slay. */
const STRIKE = icon('<path d="M20 3l-1.5 5.5L9 18l-3-3 9.5-9.5zM7.5 16.5 4 20M5 14l5 5"/>', 'hud-strike');

export type GuardianBarState = 'hidden' | 'fight' | 'yield' | 'resolved';

/** Seconds the outcome stays up after the encounter ends. A spare resolves on the room change, so it needs long enough to read there. */
const OUTCOME_SECONDS = 4.5;

/**
 * The guardian's health bar (#73): top centre, with a notch where it yields.
 * When it yields the bar turns hatched with a dashed frame and two hints
 * appear, a kneeling stag and "walk away to spare" beside "strike to slay",
 * each with its own icon, so the choice reads by shape before colour.
 */
export class GuardianBar {
	readonly root = document.createElement('div');
	private readonly name: HTMLElement;
	private readonly fill: HTMLElement;
	private readonly outcome: HTMLElement;
	guardianId: string | null = null;
	state: GuardianBarState = 'hidden';
	share = 1;
	private outcomeLeft = 0;

	constructor(labels: { spare: string; slay: string }, yieldShare: number) {
		this.root.className = 'hud-guardian';
		this.root.hidden = true;
		this.root.innerHTML = `
			<p class="hud-guardian-name"></p>
			<div class="hud-guardian-bar" role="meter" aria-valuemin="0" aria-valuemax="100">
				<div class="hud-guardian-fill"></div>
				<div class="hud-guardian-notch"></div>
			</div>
			<div class="hud-guardian-yield">
				${KNEEL}
				<span class="hud-guardian-choice" data-choice="spare">${WALK}<span></span></span>
				<span class="hud-guardian-choice" data-choice="slay">${STRIKE}<span></span></span>
			</div>
			<p class="hud-guardian-outcome"></p>`;
		this.name = this.root.querySelector('.hud-guardian-name') as HTMLElement;
		this.fill = this.root.querySelector('.hud-guardian-fill') as HTMLElement;
		this.outcome = this.root.querySelector('.hud-guardian-outcome') as HTMLElement;
		(this.root.querySelector('[data-choice="spare"] span') as HTMLElement).textContent = labels.spare;
		(this.root.querySelector('[data-choice="slay"] span') as HTMLElement).textContent = labels.slay;
		this.root.style.setProperty('--notch', String(yieldShare));
	}

	encounter(guardianId: string, name: string): void {
		this.guardianId = guardianId;
		this.name.textContent = name;
		this.root.querySelector('.hud-guardian-bar')!.setAttribute('aria-label', name);
		this.share = 1;
		this.setState('fight');
	}

	yielded(): void {
		if (this.state === 'fight') this.setState('yield');
	}

	resolved(outcome: GuardianOutcome, text: string): void {
		if (this.state === 'hidden') return;
		this.outcome.textContent = text;
		this.root.dataset.outcome = outcome;
		this.outcomeLeft = OUTCOME_SECONDS;
		this.setState('resolved');
	}

	hide(): void {
		this.guardianId = null;
		this.setState('hidden');
	}

	/** `health` is null while the guardian has no damageable (mid-kneel): keep the last share. */
	update(realDt: number, health: { health: number; maxHealth: number } | null): void {
		if (this.state === 'hidden') return;
		if (health) this.share = healthShare(health.health, health.maxHealth);
		this.fill.style.setProperty('--share', this.share.toFixed(3));
		this.root.querySelector('.hud-guardian-bar')!.setAttribute('aria-valuenow', String(Math.round(this.share * 100)));
		if (this.state === 'resolved' && (this.outcomeLeft -= realDt) <= 0) this.hide();
	}

	private setState(state: GuardianBarState): void {
		this.state = state;
		this.root.dataset.state = state;
		this.root.hidden = state === 'hidden';
	}
}
