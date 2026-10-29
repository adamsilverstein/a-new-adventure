import type { KingdomStore } from '@core/kingdom';

/** The erase button ignores presses this soon after it appears, so a double click or double tap can't reach it. */
export const RESET_ARM_MS = 500;

export type ResetState = 'idle' | 'confirming' | 'done';

/**
 * The New kingdom flow (#18): ask, then confirm, then wipe and restart. Nothing
 * touches the save until `confirm()` succeeds. DOM-free so it is unit-tested.
 */
export class KingdomReset {
	state: ResetState = 'idle';
	private armedAt = 0;

	constructor(
		private readonly kingdom: Pick<KingdomStore, 'reset'>,
		/** Start a fresh run on the wiped save (the game reloads the page). */
		private readonly restart: () => void,
		private readonly now: () => number = () => performance.now(),
		private readonly newSeed: () => number = () => (Math.random() * 2 ** 32) >>> 0,
	) {}

	request(): void {
		if (this.state !== 'idle') return;
		this.state = 'confirming';
		this.armedAt = this.now() + RESET_ARM_MS;
	}

	cancel(): void {
		if (this.state === 'confirming') this.state = 'idle';
	}

	/** True when the kingdom was wiped. False if not asked first or pressed too soon. */
	confirm(): boolean {
		if (this.state !== 'confirming' || this.now() < this.armedAt) return false;
		this.state = 'done';
		this.kingdom.reset(this.newSeed());
		this.restart();
		return true;
	}
}
