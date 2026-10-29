import type { GameContext, GameSystem } from '@core/context';
import type { Rng } from '@core/rng';
import { changeableRooms } from '../world/rooms';

/**
 * generation/ (#7): run lifecycle and the heir handoff - death to next heir,
 * the inherited chest, and choosing which rooms change state.
 * STUB: restarts after a short delay and changes up to 2 rooms at random.
 */
export function createGenerationSystem(): GameSystem {
	let ctx: GameContext;
	let rng: Rng;
	let runSeq = 0;
	let runStartMs = 0;
	let nextHeirAt: number | null = null;
	const DEATH_DELAY_S = 2;
	const NAMES = ['Aldric', 'Bryn', 'Cael', 'Della', 'Edmund', 'Fenna', 'Gareth', 'Hild'];

	function startRun(): void {
		const save = ctx.kingdom.get();
		const runId = `g${save.generation}-r${++runSeq}`;
		runStartMs = ctx.time.elapsed * 1000;
		ctx.bus.emit('run:started', { runId, generation: save.generation, heirName: save.heir.name });
	}

	function nextGeneration(cause: 'died' | 'banked'): void {
		const durationMs = ctx.time.elapsed * 1000 - runStartMs;
		ctx.bus.emit('run:ended', { runId: ctx.run.runId, cause, durationMs });
		const changed = rng
			.shuffle(changeableRooms())
			.slice(0, 2)
			.map((room) => {
				const options = Object.keys(room.states).filter((s) => s !== 'base');
				return { id: room.id, stateId: rng.pick(options) };
			});
		ctx.kingdom.update((s) => {
			s.history.push({ generation: s.generation, heirName: s.heir.name, cause, roomId: ctx.entities.currentRoomId, coinsBanked: s.bank, coinsLost: 0 });
			s.generation++;
			s.heir = { name: NAMES[(s.generation - 1) % NAMES.length] ?? 'Heir', generation: s.generation };
			s.inheritedChest = { itemId: null, note: null, opened: false };
		});
		const generation = ctx.kingdom.get().generation;
		for (const { id, stateId } of changed) {
			const rec = ctx.kingdom.room(id);
			rec.stateId = stateId;
			rec.changedInGeneration = generation;
		}
		ctx.kingdom.save();
		ctx.bus.emit('generation:started', { generation, heirName: ctx.kingdom.get().heir.name, changedRooms: changed.map((c) => c.id) });
		startRun();
	}

	return {
		id: 'generation',
		init(c) {
			ctx = c;
			rng = c.rng.fork('generation');
			c.bus.on('game:ready', () => {
				const save = c.kingdom.get();
				c.bus.emit('generation:started', { generation: save.generation, heirName: save.heir.name, changedRooms: [] });
				startRun();
			});
			c.bus.on('player:died', () => {
				nextHeirAt = c.time.elapsed + DEATH_DELAY_S;
			});
			c.debug.action('nextGeneration', (() => nextGeneration('died')) as never);
		},
		update() {
			if (nextHeirAt !== null && ctx.time.elapsed >= nextHeirAt) {
				nextHeirAt = null;
				nextGeneration('died');
			}
		},
	};
}
