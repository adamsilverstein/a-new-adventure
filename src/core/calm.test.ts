import { beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from './bus';
import { watchCalm } from './calm';
import { Entities, type Damageable, type PlayerHandle } from './entities';
import type { GameEvents } from './events';

describe('watchCalm (#573)', () => {
	let bus: EventBus<GameEvents>;
	let entities: Entities;
	let calm: () => boolean;
	const heir = { controllable: true } as PlayerHandle;
	const enemy = (roomId: string, health = 3) => entities.damageables.add({ id: `foe-${roomId}`, kind: 'enemy', roomId, health } as Damageable);

	beforeEach(() => {
		bus = new EventBus<GameEvents>();
		entities = new Entities();
		entities.currentRoomId = 'old-shrine';
		entities.player = { ...heir };
		calm = watchCalm(bus, entities);
	});

	it('is calm in a room with nobody to fight', () => {
		expect(calm()).toBe(true);
	});

	it('is not while an enemy lives here, wherever others are', () => {
		enemy('ruined-bridge');
		expect(calm()).toBe(true);
		const gone = enemy('old-shrine');
		expect(calm()).toBe(false);
		gone();
		expect(calm()).toBe(true);
	});

	it('is not from a guardian\'s first move until it is settled: it leaves the fight\'s targets when it kneels', () => {
		const about = { guardianId: 'stag', roomId: 'old-shrine' };
		bus.emit('guardian:fighting', { ...about, on: true });
		bus.emit('guardian:yielded', { ...about, position: { x: 0, y: 0, z: 0 } });
		expect(calm()).toBe(false);
		bus.emit('guardian:fighting', { ...about, on: false });
		expect(calm()).toBe(true);
	});

	it('is not in a cutscene, even two that overlap, and a cut-off one is forgotten by the next run', () => {
		bus.emit('cinematic:started', { id: 'stash-open' });
		bus.emit('cinematic:started', { id: 'home-ask' });
		bus.emit('cinematic:ended', { id: 'stash-open' });
		expect(calm()).toBe(false);
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'Bryn' });
		expect(calm()).toBe(true);
	});

	it('is not from the first sign of a surprise until it is over, or the heir has left or died', () => {
		const about = { event: 'ambush', roomId: 'old-shrine' } as const;
		const warn = () => {
			bus.emit('surprise:warned', { ...about, seconds: 1.5 });
			expect(calm()).toBe(false);
		};
		warn();
		// Nobody has come yet, or the next wave is still in the hedge.
		bus.emit('surprise:started', { ...about, generation: 1 });
		expect(calm()).toBe(false);
		bus.emit('surprise:ended', { ...about, generation: 1, won: true });
		expect(calm()).toBe(true);
		warn();
		bus.emit('surprise:called-off', about);
		expect(calm()).toBe(true);
		warn();
		bus.emit('room:exited', { roomId: 'old-shrine' });
		expect(calm()).toBe(true);
		warn();
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'Bryn' });
		expect(calm()).toBe(true);
	});

	it('is not while a runaway is on its way with the chest, though it is no enemy and comes unannounced', () => {
		const about = { event: 'runaway', roomId: 'old-shrine', generation: 1 } as const;
		bus.emit('surprise:started', about);
		expect(calm()).toBe(false);
		bus.emit('surprise:ended', { ...about, won: false });
		expect(calm()).toBe(true);
	});

	it('is not behind the generation card, nor while the heir cannot move', () => {
		bus.emit('generation:started', { generation: 2, heirName: 'Bryn', changedRooms: [] });
		expect(calm()).toBe(false);
		bus.emit('intro:finished', { generation: 2 });
		expect(calm()).toBe(true);
		entities.player!.controllable = false;
		expect(calm()).toBe(false);
	});
});
