import type { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { ROOMS } from '../../world/rooms';
import { CALM_VILLAGE, type MusicState } from './mix';

/**
 * Reads game state for the music from events: the area from `room:entered`,
 * live enemies in the room, the guardian fight, and the pause between a death
 * and the next heir. Calls `onChange` whenever the state changes, with
 * `cleared` when the last enemy in a room dies (not on leaving it), the same
 * moment the `room-clear` cue plays.
 */
export class MusicDirector {
	state: MusicState = CALM_VILLAGE;
	private readonly enemies = new Set<string>();
	/** A guardian's room, friendly or not, which has its own ending cues instead of `room-clear`. */
	private guardianRoom = false;
	readonly offs: (() => void)[];

	constructor(
		bus: EventBus<GameEvents>,
		private readonly onChange: (s: MusicState, cleared?: boolean) => void,
	) {
		this.offs = [
			// enemies/ spawns in its own room:entered handler, which runs before this one, so the count clears on exit.
			bus.on('room:exited', () => {
				this.enemies.clear();
				this.guardianRoom = false;
				this.set({ enemies: 0, guardian: false });
			}),
			bus.on('room:entered', ({ roomId }) => this.set({ area: ROOMS[roomId]?.area ?? 'village' })),
			bus.on('enemy:spawned', ({ id }) => {
				this.enemies.add(id);
				this.set({ enemies: this.enemies.size });
			}),
			bus.on('enemy:died', ({ id }) => {
				if (this.enemies.delete(id)) this.set({ enemies: this.enemies.size }, this.enemies.size === 0 && !this.guardianRoom);
			}),
			bus.on('guardian:encountered', ({ disposition }) => {
				this.guardianRoom = true;
				if (disposition !== 'friendly') this.set({ guardian: true });
			}),
			bus.on('guardian:yielded', () => this.set({ guardian: false })),
			bus.on('guardian:resolved', () => this.set({ guardian: false })),
			bus.on('player:died', () => this.set({ mourning: true })),
			bus.on('run:started', () => this.set({ mourning: false })),
		];
	}

	dispose(): void {
		for (const off of this.offs) off();
	}

	private set(patch: Partial<MusicState>, cleared = false): void {
		const next = { ...this.state, ...patch };
		if (JSON.stringify(next) === JSON.stringify(this.state)) return;
		this.state = next;
		this.onChange(next, cleared);
	}
}
