import type { GameContext, GameSystem } from '@core/context';
import { ROOMS } from '../world/rooms';

/**
 * loot/ (#6): drops, coin pickups (spray + magnet), the pouch, the bank,
 * relics left at death. STUB: drops are collected instantly; bank and relics are minimal.
 */
export function createLootSystem(): GameSystem {
	let ctx: GameContext;
	let dropSeq = 0;
	let offBank: (() => void) | null = null;

	function drop(sourceId: string, value: number, position: { x: number; y: number; z: number }): void {
		const dropId = `drop-${++dropSeq}`;
		ctx.bus.emit('loot:dropped', { dropId, position, value, sourceId });
		// TODO(#6): spawn coins and collect on contact/magnet instead of instantly.
		ctx.run.pouch += value;
		ctx.bus.emit('loot:picked', { dropId, value, pouch: ctx.run.pouch, position });
	}

	function bank(): void {
		const amount = ctx.run.pouch;
		if (amount <= 0) return;
		ctx.run.pouch = 0;
		ctx.kingdom.update((s) => (s.bank += amount));
		ctx.kingdom.save();
		ctx.bus.emit('loot:banked', { amount, bankTotal: ctx.kingdom.get().bank });
	}

	return {
		id: 'loot',
		init(c) {
			ctx = c;
			c.bus.on('breakable:smashed', ({ id, roomId, position }) => {
				const propId = id.slice(roomId.length + 1);
				const room = ROOMS[roomId];
				const prop = room && Object.values(room.states).flatMap((s) => s.props).find((p) => p.id === propId);
				drop(id, prop?.loot ?? 1, position);
			});
			c.bus.on('enemy:died', ({ id, position }) => drop(id, 3, position));
			c.bus.on('room:entered', ({ roomId }) => {
				offBank?.();
				offBank = null;
				const spot = ROOMS[roomId]?.states.base.props.find((p) => p.kind === 'bank');
				if (!spot) return;
				offBank = c.entities.interactables.add({
					id: `${roomId}:bank`,
					roomId,
					radius: 1.6,
					prompt: 'prompt.bank',
					position: () => ({ x: spot.x, y: 0, z: spot.z }),
					enabled: () => c.run.pouch > 0,
					interact: bank,
				});
			});
			c.bus.on('player:died', ({ position, roomId }) => {
				const coins = c.run.pouch;
				if (coins <= 0) return;
				const save = c.kingdom.get();
				const relicId = `relic-${save.generation}`;
				c.kingdom.update((s) => s.relics.push({ id: relicId, roomId, position, coins, generation: s.generation, heirName: s.heir.name }));
				c.run.pouch = 0;
				c.bus.emit('relic:dropped', { relicId, roomId, position, coins });
			});
			c.debug.action('bank', bank as never);
		},
	};
}
