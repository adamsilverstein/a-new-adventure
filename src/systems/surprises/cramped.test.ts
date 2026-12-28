import { Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { createSurprisesSystem } from '.';
import { SURPRISE, type SurprisesSlice } from './rules';

/** Whether the HUD leaves any floor clear. */
let clear = false;
vi.mock('./stage', () => ({
	createStage: () => ({ still: true, ready() {}, dim() {}, eyes() {}, view: () => ({ eyes: () => clear, body: () => clear }), burst() {}, birds() {}, frame() {}, clear() {}, stats: () => ({}) }),
}));
beforeEach(() => void vi.stubGlobal('document', {}));
afterEach(() => void vi.unstubAllGlobals());

function armed() {
	clear = false;
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 2);
	entities.player = { position: new Vector3(), velocity: new Vector3(), controllable: true } as unknown as PlayerHandle;
	entities.damageables.add({ id: 'player', team: 'player', kind: 'player', subkind: 'heir', roomId: '', radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x: 0, y: 0, z: 0 }) });
	const system = createSurprisesSystem();
	system.init({ bus, entities, kingdom, time: { speed: 1 }, debug: new Debug(), overlay: {} } as unknown as GameContext);
	const log: string[] = [];
	bus.on('surprise:warned', () => log.push('warned'));
	bus.on('doors:shut', ({ shut }) => log.push(shut ? 'shut' : 'open'));
	bus.on('enemy:reinforce', ({ spawns }) => log.push(`wave ${spawns.length}`));
	kingdom.update((s) => (s.systems.surprises = { generation: s.generation, rooms: 99, done: false, last: null } satisfies SurprisesSlice as never));
	entities.currentRoomId = 'mushroom-ring';
	bus.emit('room:entered', { roomId: 'mushroom-ring', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	return { log, run: (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) system.update!(1 / 60); } };
}

it('waits with the doors open while the HUD covers the floor round the heir, and springs once they are clear of it', () => {
	const g = armed();
	g.run(SURPRISE.patience / 2);
	expect(g.log).toEqual([]);
	clear = true;
	g.run(SURPRISE.again + 0.1);
	expect(g.log).toEqual(['warned']);
});

it('is not held off for ever by an heir who stands still: it takes the best places left', () => {
	const g = armed();
	g.run(SURPRISE.patience);
	expect(g.log).toEqual([]);
	g.run(SURPRISE.again + SURPRISE.quiet + 0.2);
	expect(g.log).toEqual(['warned']);
	g.run(SURPRISE.dread + SURPRISE.warning + 0.1);
	expect(g.log.slice(0, 3)).toEqual(['warned', 'shut', 'wave 2']);
});
