import type { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { ROOMS } from '../../world/rooms';
import { CALM_VILLAGE, depthLevel, isWounded, type MusicState } from './mix';

/** Doors between the village and each room by the shortest way, whatever is sealed or flooded this generation. */
export const ROOM_HOPS: Readonly<Record<string, number>> = (() => {
	const hops: Record<string, number> = { village: 0 };
	const queue = ['village'];
	for (const id of queue) {
		for (const door of ROOMS[id]?.doors ?? []) {
			if (hops[door.to] !== undefined) continue;
			hops[door.to] = hops[id]! + 1;
			queue.push(door.to);
		}
	}
	return hops;
})();

/**
 * Reads game state for the music from events: the area from `room:entered`,
 * live enemies in the room, the guardian fight, and the pause between a death
 * and the next heir. From #257 also how deep the heir is (doors from the
 * village, and the generation from `run:started`) and whether they are on
 * their last heart (`player:damaged`, `player:healed`). Calls `onChange`
 * whenever the state changes, with `cleared` when the last enemy in a room
 * dies (not on leaving it), the same moment the `room-clear` cue plays.
 */
export class MusicDirector {
	state: MusicState = CALM_VILLAGE;
	private readonly enemies = new Set<string>();
	/** A guardian's room, friendly or not, which has its own ending cues instead of `room-clear`. */
	private guardianRoom = false;
	private hops = 0;
	private generation = 1;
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
			bus.on('room:entered', ({ roomId }) => {
				this.hops = ROOM_HOPS[roomId] ?? 0;
				this.set({ area: ROOMS[roomId]?.area ?? 'village', depth: depthLevel(this.hops, this.generation) });
			}),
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
			bus.on('player:damaged', ({ hearts, maxHearts }) => this.set({ wounded: isWounded(hearts, maxHearts) })),
			bus.on('player:healed', ({ hearts, maxHearts }) => this.set({ wounded: isWounded(hearts, maxHearts) })),
			bus.on('player:died', () => this.set({ mourning: true, wounded: false })),
			bus.on('run:started', ({ generation }) => {
				this.generation = generation;
				this.set({ mourning: false, wounded: false, depth: depthLevel(this.hops, generation) });
			}),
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
