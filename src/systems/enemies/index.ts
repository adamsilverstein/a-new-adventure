import type { GameContext, GameSystem } from '@core/context';

/**
 * enemies/ (#5): melee rusher and ranged caster AI, spawning from room data.
 * STUB: spawns nothing yet.
 */
export function createEnemiesSystem(): GameSystem {
	let ctx: GameContext;
	return {
		id: 'enemies',
		init(c) {
			ctx = c;
			// TODO(#5): on room:entered, read ROOMS[roomId].states[stateId].spawns and spawn enemies.
			c.bus.on('room:exited', () => {
				for (const d of ctx.entities.damageables.all()) if (d.kind === 'enemy') ctx.entities.damageables.remove(d.id);
			});
		},
	};
}
