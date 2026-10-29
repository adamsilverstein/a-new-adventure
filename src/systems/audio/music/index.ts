import type { GameContext } from '@core/context';
import { ROOMS } from '../../world/rooms';
import type { AudioEngine } from '../engine';
import type { MusicState } from './layers';
import { MusicPlayer } from './player';

/**
 * Wire the music (#67) to the game: build it once the context unlocks, follow
 * the heir's area, the live enemies in their room and guardian fights, and
 * schedule the score each frame. Returns `frame` and the unsubscribers.
 */
export function startMusic(c: GameContext, engine: AudioEngine): { frame(): void; offs: (() => void)[]; player: MusicPlayer } {
	const player = new MusicPlayer();
	const state: MusicState = { area: 'village', enemies: 0, guardian: false };
	let room: string | null = null;
	const fights = new Set<string>();
	engine.whenReady((ac, mixer) => player.attach(ac, mixer));

	const update = (next: Partial<MusicState>) => {
		const changed = Object.entries(next).some(([k, v]) => state[k as keyof MusicState] !== v);
		if (!changed) return;
		Object.assign(state, next);
		player.setState(state);
	};

	const offs = [
		c.bus.on('room:entered', ({ roomId }) => {
			room = roomId;
			update({ area: ROOMS[roomId]?.area ?? 'village' });
		}),
		c.bus.on('guardian:encountered', ({ guardianId }) => {
			fights.add(guardianId);
			update({ guardian: true });
		}),
		c.bus.on('guardian:resolved', ({ guardianId }) => {
			fights.delete(guardianId);
			update({ guardian: fights.size > 0 });
		}),
	];

	return {
		player,
		offs,
		frame() {
			let enemies = 0;
			for (const d of c.entities.damageables.all()) if (d.kind === 'enemy' && d.roomId === room && d.health > 0) enemies++;
			update({ enemies: Math.min(enemies, 1) });
			player.tick();
		},
	};
}
