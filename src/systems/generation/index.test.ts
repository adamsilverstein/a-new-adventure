import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { DANGER, dangerLevel } from '@core/danger';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KINGDOM_SAVE_VERSION, KingdomStore } from '@core/kingdom';
import { lifeOf } from '@core/life';
import { MemoryStorage } from '@core/storage';
import { lookFor } from '@art/index';
import { ROOMS, canReach, changeableRooms, spawnsIn, thiefSpawn } from '../world/rooms';
import { HANDOFF_DELAY_S, createGenerationSystem } from '.';
import { HEIRLOOM } from './notes';
import type { RoomDeeds } from './rules';

const DT = 1 / 60;

function setup(storage = new MemoryStorage(), { title = false, resume = false } = {}) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	const entities = new Entities();
	const run = newRunState();
	const time = { elapsed: 0 };
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	bus.on('run:started', ({ runId }) => Object.assign(run, newRunState(run.runsThisSession + 1), { runId }));
	const debug = new Debug();
	const ctx = { bus, kingdom, entities, run, time, debug, overlay: null, options: { title, resume } } as unknown as GameContext;
	const system = createGenerationSystem();
	system.init(ctx);
	const step = (seconds: number) => {
		for (let i = 0; i < Math.ceil(seconds / DT); i++) {
			time.elapsed += DT;
			system.update?.(DT);
		}
		system.frame?.(0, DT);
	};
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const deeds = () => debug.snapshot().deeds as Record<string, RoomDeeds | undefined>;
	return { deeds, bus, kingdom, entities, run, log, step, of, storage, types: () => log.map((e) => e.type) };
}

const died = (roomId = 'village') => ({ position: { x: 0, y: 0.85, z: 0 }, roomId, sourceId: 'rusher-1' });

/** A page to leave: call before `setup()`, and the returned function fires `pagehide`. */
function page(): () => void {
	const window = new EventTarget();
	vi.stubGlobal('window', window);
	vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
	return () => void window.dispatchEvent(new Event('pagehide'));
}

afterEach(() => vi.unstubAllGlobals());

describe('generation lifecycle', () => {
	it('starts generation 1 on game:ready with the founder in the chest', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.types().filter((type) => type !== 'game:ready')).toEqual(['generation:started', 'run:started']);
		expect(s.of('run:started')[0]).toMatchObject({ generation: 1, heirName: 'Aldric' });
		expect(s.kingdom.get().inheritedChest).toMatchObject({ itemId: HEIRLOOM, opened: false });
	});

	it('waits for the title before the first run, with the save already brought up to date (#580)', () => {
		const s = setup(undefined, { title: true });
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.types()).not.toContain('generation:started');
		expect(s.types()).not.toContain('run:started');
		expect(s.kingdom.get().heir.look).toBeDefined();
		s.bus.emit('title:closed', {});
		expect(s.types().filter((type) => type.endsWith(':started'))).toEqual(['generation:started', 'run:started']);
	});

	it('gives each heir a look from the seed, aged by generation, and records it in the history', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const first = s.kingdom.get().heir.look!;
		expect(first).toEqual(lookFor(s.kingdom.get().seed, 1, 'young'));
		for (const age of ['adult', 'old'] as const) {
			s.bus.emit('player:died', died());
			s.step(HANDOFF_DELAY_S + 0.1);
			const { heir, generation, seed } = s.kingdom.get();
			expect(heir.look).toEqual(lookFor(seed, generation, age));
			s.bus.emit('run:continue', { generation });
		}
		const history = s.kingdom.get().history;
		expect(history.map((h) => h.look?.age)).toEqual(['young', 'adult']);
		expect(history[0]!.look).toEqual(first);
		expect(new Set(history.map((h) => JSON.stringify(h.look!.params))).size).toBe(2);
	});

	it('hands over at once when the player presses through the fall, and only then (#637)', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('heir:hurried', {});
		s.step(0.1);
		expect(s.kingdom.get().generation).toBe(1);
		s.bus.emit('player:died', died());
		s.step(HANDOFF_DELAY_S / 2);
		expect(s.kingdom.get().generation).toBe(1);
		s.bus.emit('heir:hurried', {});
		s.step(0.1);
		expect(s.kingdom.get().generation).toBe(2);
		s.step(HANDOFF_DELAY_S);
		expect(s.kingdom.get().generation).toBe(2);
	});

	it('records the relic coins as lost, loose ones too, and who picked them up later (#212)', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		// Coins still loose at death: the pouch is empty, but loot/ puts them in the relic.
		s.run.pouch = 0;
		s.bus.emit('player:died', died('well-yard'));
		s.bus.emit('relic:dropped', { relicId: 'relic-1', roomId: 'well-yard', position: { x: 0, y: 0, z: 0 }, coins: 2 });
		expect(s.kingdom.get().history[0]).toMatchObject({ heirName: 'Aldric', coinsLost: 2 });
		s.step(HANDOFF_DELAY_S + 0.1);
		s.bus.emit('run:continue', { generation: 2 });
		const heir = s.kingdom.get().heir.name;
		s.bus.emit('relic:recovered', { relicId: 'relic-1', roomId: 'well-yard', coins: 2, fromGeneration: 1 });
		expect(s.kingdom.get().history[0]!.recovered).toEqual([{ coins: 2, by: heir }]);
		// Saved with the relic's removal, so a reload keeps it.
		expect(JSON.parse(s.storage.getItem('ana:kingdom:test')!).history[0].recovered).toEqual([{ coins: 2, by: heir }]);
		// The heir's own reload relic has no history record yet: nothing to note.
		s.bus.emit('relic:recovered', { relicId: 'relic-2-left', roomId: 'village', coins: 3, fromGeneration: 2 });
		expect(s.kingdom.get().history.every((h) => h.generation !== 2)).toBe(true);
	});

	it('backfills a missing look on an M1 save without changing anything else', () => {
		const storage = new MemoryStorage();
		const first = setup(storage);
		first.bus.emit('game:ready', { seed: 5 });
		first.kingdom.update((k) => void delete k.heir.look);
		first.kingdom.save();
		const s = setup(storage);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.kingdom.get().heir).toEqual({ name: 'Aldric', generation: 1, look: lookFor(s.kingdom.get().seed, 1, 'young') });
	});

	it('opening the inherited chest grants the heirloom and shows the note, once', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const open = () => s.bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		open();
		open();
		expect(s.of('item:granted')).toEqual([{ itemId: HEIRLOOM, source: 'inherited-chest' }]);
		expect(s.of('note:shown')).toHaveLength(1);
		// magic/ is the only writer of kingdom.items (#56).
		expect(s.kingdom.get().items).toEqual([]);
		expect(s.kingdom.get().inheritedChest.opened).toBe(true);
	});

	it('hands over to the next heir after the delay, with changed rooms and a note from the fallen', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('breakable:smashed', { id: 'pot-corridor:pot-row-1', kind: 'pot', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.run.pouch = 7;
		s.bus.emit('player:died', died('pot-corridor'));
		s.step(HANDOFF_DELAY_S - 0.1);
		expect(s.of('generation:started')).toHaveLength(1);
		const [record] = s.kingdom.get().history;
		expect(record).toMatchObject({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'pot-corridor', coinsBanked: 0, coinsLost: 7, look: s.kingdom.get().history[0]!.look });
		expect(record!.look).toBeDefined();
		expect(record!.changes![0]).toEqual({ roomId: 'pot-corridor', from: 'base', to: 'collapsed', reason: 'died' });

		s.step(0.2);
		const save = s.kingdom.get();
		expect(save.generation).toBe(2);
		expect(save.heir.name).not.toBe('Aldric');
		const lifecycle = () => s.types().filter((type) => type !== 'kingdom:saved');
		const changes = record!.changes!;
		expect(lifecycle().slice(-2 - changes.length)).toEqual(['run:ended', 'generation:started', ...changes.map(() => 'room:changed')]);
		expect(s.of('room:changed')).toEqual(changes.map(({ roomId, from, to, reason }) => ({ roomId, from, to, reason, generation: 2 })));

		// The next run waits for "Continue as <heir>"; a stale generation is ignored.
		s.step(5);
		s.bus.emit('run:continue', { generation: 1 });
		expect(lifecycle().at(-1)).toBe('run:continue');
		s.bus.emit('run:continue', { generation: 2 });
		expect(lifecycle().slice(-2)).toEqual(['run:started', 'run:continue']);
		expect(s.of('run:started').at(-1)).toMatchObject({ generation: 2, heirName: save.heir.name });
		s.bus.emit('run:continue', { generation: 2 });
		expect(s.of('run:started')).toHaveLength(2);
		const started = s.of('generation:started')[1]!;
		expect(started).toMatchObject({ generation: 2, heirName: save.heir.name });
		expect(started.changedRooms).toHaveLength(Math.min(2, changeableRooms().length));
		for (const id of started.changedRooms) {
			expect(save.rooms[id]).toMatchObject({ changedInGeneration: 2 });
			expect(save.rooms[id]!.stateId).not.toBe('base');
		}
		expect(save.inheritedChest).toMatchObject({ itemId: HEIRLOOM, opened: false, note: { author: 'Aldric' } });
		expect(save.inheritedChest.note!.text).toContain('I fell in');

		// Play shows the short letter; the whole one is kept with the heir who wrote it (#634).
		s.bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		const { text, short } = save.inheritedChest.note!;
		expect(s.of('note:shown')).toEqual([{ text: short, author: 'Aldric' }]);
		expect(short!.split(/\s+/).length).toBeLessThanOrEqual(20);
		expect(text).toContain('The gauntlets are yours now.');
		expect(record!.letter).toBe(text);
	});

	it('shows only the opening of a letter saved before it had a short form (#634)', () => {
		const s = setup();
		s.kingdom.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Bryn', generation: 2 };
			k.inheritedChest = { itemId: HEIRLOOM, note: { text: 'I fell in the weir. The river rose. I smashed up the market and the shop front fell in. Look behind it. The gauntlets are yours now.', author: 'Aldric' }, opened: false };
		});
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		expect(s.of('note:shown')).toEqual([{ text: 'I fell in the weir. The river rose. I smashed up the market and the shop front fell in.', author: 'Aldric' }]);
	});

	it('tells the next heir about a seal this heir broke, not one an older heir broke (#517)', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.kingdom.update((k) => {
			k.seals['seal-stone'] = { broken: true, generation: 0, heirName: 'Founder', outcome: 'spared' };
			k.seals['river-seal'] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'passed' };
		});
		s.bus.emit('player:died', died());
		s.step(HANDOFF_DELAY_S + 0.1);
		const text = s.kingdom.get().inheritedChest.note!.text;
		expect(text).toContain('I broke the river seal.');
		expect(text).not.toContain('forest seal');
	});

	it('moves a changed room on along its chain the next time, and says so', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		for (const generation of [2, 3]) {
			s.bus.emit('player:died', died('pot-corridor'));
			s.step(HANDOFF_DELAY_S + 0.1);
			s.bus.emit('run:continue', { generation });
		}
		expect(s.kingdom.get().rooms['pot-corridor']).toMatchObject({ stateId: 'bridged', changedInGeneration: 3 });
		const corridor = s.of('room:changed').filter((e) => e.roomId === 'pot-corridor');
		expect(corridor.map(({ from, to, generation }) => [from, to, generation])).toEqual([
			['base', 'collapsed', 2],
			['collapsed', 'bridged', 3],
		]);
		expect(s.kingdom.get().history.map((h) => h.changes?.[0]?.to)).toEqual(['collapsed', 'bridged']);
	});

	it('counts heavy Ember use in a room as a fight there', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.entities.currentRoomId = 'well-yard';
		const at = { x: 0, y: 0, z: 0 };
		for (let i = 0; i < 3; i++) {
			s.bus.emit('spell:attack', { id: `ember-${i}`, spellId: 'ember', origin: at, direction: at, radius: 1, damage: 1, knockback: 1, burns: true });
		}
		expect(s.deeds()['well-yard']?.burned).toBe(3);
		s.bus.emit('player:died', died('village'));
		expect(s.kingdom.get().history[0]!.changes).toContainEqual(expect.objectContaining({ roomId: 'well-yard', reason: 'fought' }));
	});

	it('counts a swarm as one fight per spawn group, and brambles at a third of a smash', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const at = { x: 0, y: 0, z: 0 };
		for (let i = 0; i < 8; i++) s.bus.emit('enemy:died', { id: `swarm-hive:s1.${i}`, kind: 'swarm', roomId: 'swarm-hive', position: at });
		for (let i = 0; i < 5; i++) s.bus.emit('enemy:died', { id: `swarm-hive:s2.${i}`, kind: 'swarm', roomId: 'swarm-hive', position: at });
		s.bus.emit('enemy:died', { id: 'swarm-hive:r1', kind: 'rusher', roomId: 'swarm-hive', position: at });
		expect(s.deeds()['swarm-hive']?.fought).toBe(3);
		for (let i = 0; i < 4; i++) s.bus.emit('breakable:smashed', { id: `bramble-path:b${i}`, kind: 'bramble', roomId: 'bramble-path', position: at, direction: at });
		expect(s.deeds()['bramble-path']).toMatchObject({ smashed: 0, brambles: 4 });
	});

	it('counts a seven-critter swarm as one fight, so it never outweighs a death or a rusher fight', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const at = { x: 0, y: 0, z: 0 };
		for (let i = 0; i < 7; i++) s.bus.emit('enemy:died', { id: `swarm-hive:midges.${i}`, kind: 'swarm', roomId: 'swarm-hive', position: at });
		s.bus.emit('enemy:died', { id: 'bramble-path:r1', kind: 'rusher', roomId: 'bramble-path', position: at });
		s.bus.emit('enemy:died', { id: 'bramble-path:r2', kind: 'rusher', roomId: 'bramble-path', position: at });
		expect(s.deeds()['swarm-hive']?.fought).toBe(1);
		// Enemies danger added (#569) don't make a room likelier to change.
		s.bus.emit('enemy:died', { id: 'swarm-hive:danger-1', kind: 'rusher', roomId: 'swarm-hive', position: at });
		s.bus.emit('enemy:died', { id: 'swarm-hive:danger-2.0', kind: 'swarm', roomId: 'swarm-hive', position: at });
		expect(s.deeds()['swarm-hive']?.fought).toBe(1);
		s.bus.emit('player:died', died('pot-corridor'));
		const changes = s.kingdom.get().history[0]!.changes!;
		expect(changes[0]).toMatchObject({ roomId: 'pot-corridor', reason: 'died' });
		expect(changes.map((c) => c.roomId)).toEqual(['pot-corridor', 'bramble-path', 'swarm-hive']);
	});

	it('counts a broken cracked wall once', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const at = { x: 0, y: 0, z: 0 };
		s.bus.emit('breakable:smashed', { id: 'cracked-wall:cracked', kind: 'cracked-wall', roomId: 'cracked-wall', position: at, direction: at });
		s.bus.emit('wall:broken', { id: 'cracked', roomId: 'cracked-wall', position: at });
		s.bus.emit('player:died', died());
		expect(s.deeds()['cracked-wall']?.smashed).toBe(1);
	});

	it('ignores a second death during the handoff', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('player:died', died());
		s.bus.emit('player:died', died());
		s.step(HANDOFF_DELAY_S + 0.1);
		expect(s.kingdom.get().generation).toBe(2);
		expect(s.kingdom.get().history).toHaveLength(1);
	});

	it('a reload between death and handoff still lands on the decided heir', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.bus.emit('player:died', died());
		first.step(DT);
		const decided = (first.kingdom.get().systems.generation as { pending: { heirName: string } }).pending.heirName;

		const second = setup(first.storage);
		second.bus.emit('game:ready', { seed: 5 });
		expect(second.kingdom.get().generation).toBe(2);
		expect(second.kingdom.get().heir.name).toBe(decided);
		expect(second.kingdom.get().history).toHaveLength(1);
		expect(second.of('run:ended')).toEqual([{ runId: expect.stringMatching(/^g1-/), cause: 'died', durationMs: expect.any(Number) }]);
		// The changes are announced once, by whichever session applied them.
		expect(first.of('room:changed')).toEqual([]);
		expect(second.of('room:changed').map((e) => e.roomId)).toEqual(second.kingdom.get().history[0]!.changes!.map((c) => c.roomId));
		expect(second.types().indexOf('room:changed')).toBeGreaterThan(second.types().indexOf('generation:started'));
	});
});

describe('deeds across a reload (#373)', () => {
	const at = { x: 0, y: 0, z: 0 };
	const smash = (s: ReturnType<typeof setup>, n: number) => {
		for (let i = 0; i < n; i++) s.bus.emit('breakable:smashed', { id: `pot-corridor:pot-${i}`, kind: 'pot', roomId: 'pot-corridor', position: at, direction: at });
	};
	const saved = (s: ReturnType<typeof setup>) => JSON.parse(s.storage.getItem('ana:kingdom:test')!).systems.generation.deeds as Record<string, RoomDeeds | undefined>;

	it('keeps what the heir did before the reload, and adds to it after', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		smash(first, 2);
		first.bus.emit('enemy:died', { id: 'pot-corridor:r1', kind: 'rusher', roomId: 'pot-corridor', position: at });
		first.kingdom.save();

		const s = setup(first.storage);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.deeds()['pot-corridor']).toMatchObject({ smashed: 2, fought: 1 });
		smash(s, 1);
		expect(s.deeds()['pot-corridor']).toMatchObject({ smashed: 3, fought: 1 });
		s.bus.emit('player:died', died('village'));
		expect(s.kingdom.get().history[0]!.changes!.map((c) => c.roomId)).toContain('pot-corridor');
	});

	it('saves a guardian deed at once, since guardian/ saves before it tells of the outcome', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 1 });
		expect(saved(s)['guardian-glade']).toMatchObject({ guardian: 'spared' });
	});

	it('starts the next heir with no deeds, on a continue or on a reload at either side of the handoff', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		smash(first, 2);
		first.bus.emit('player:died', died('village'));
		first.step(DT);
		// Reload between death and handoff: the pending heir is applied, and the fallen heir's deeds go with them.
		const mid = setup(first.storage);
		mid.bus.emit('game:ready', { seed: 5 });
		expect(mid.kingdom.get().generation).toBe(2);
		expect(mid.deeds()['pot-corridor']).toBeUndefined();

		first.step(HANDOFF_DELAY_S + 0.1);
		expect(saved(first)['pot-corridor']).toBeUndefined();
		first.bus.emit('run:continue', { generation: 2 });
		expect(first.deeds()).toEqual({});
	});

	it('reads a save from before deeds were kept, and one whose deeds lack a newer field', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		const raw = JSON.parse(first.storage.getItem('ana:kingdom:test') ?? JSON.stringify(first.kingdom.toJSON()));
		delete raw.systems.generation.deeds;
		const old = new MemoryStorage();
		old.setItem('ana:kingdom:test', JSON.stringify(raw));
		const s = setup(old);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.deeds()).toEqual({});
		smash(s, 1);
		expect(s.deeds()['pot-corridor']).toMatchObject({ smashed: 1 });

		raw.systems.generation.deeds = { 'pot-corridor': { smashed: 2 } };
		const partial = new MemoryStorage();
		partial.setItem('ana:kingdom:test', JSON.stringify(raw));
		const p = setup(partial);
		p.bus.emit('game:ready', { seed: 5 });
		expect(p.deeds()['pot-corridor']).toEqual({ died: false, smashed: 2, brambles: 0, fought: 0, burned: 0, visited: false, guardian: null });
	});

	it('empties the deeds with a new kingdom', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		smash(s, 2);
		s.kingdom.reset();
		expect(s.deeds()).toEqual({});
	});
});

describe('behind the Continue card (#390)', () => {
	const at = { x: 0, y: 0, z: 0 };

	it('records no deed between the handoff and the continue, so a reload there starts the heir with none', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.bus.emit('player:died', died('pot-corridor'));
		first.step(HANDOFF_DELAY_S + 0.1);
		expect(first.kingdom.get().generation).toBe(2);
		// The fallen heir's room is still live behind the card.
		first.bus.emit('enemy:died', { id: 'pot-corridor:r1', kind: 'rusher', roomId: 'pot-corridor', position: at });
		first.bus.emit('enemy:died', { id: 'pot-corridor:s1.0', kind: 'swarm', roomId: 'pot-corridor', position: at });
		first.bus.emit('breakable:smashed', { id: 'pot-corridor:pot-1', kind: 'pot', roomId: 'pot-corridor', position: at, direction: at });
		first.bus.emit('breakable:smashed', { id: 'pot-corridor:bramble-1', kind: 'bramble', roomId: 'pot-corridor', position: at, direction: at });
		first.bus.emit('wall:broken', { id: 'pot-corridor:wall', roomId: 'pot-corridor', position: at });
		first.bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: null, doorId: null, spawn: at });
		first.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 2 });
		expect(first.deeds()).toEqual({});
		first.kingdom.save();

		const s = setup(first.storage);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.kingdom.get().generation).toBe(2);
		expect(s.deeds()).toEqual({});
	});
});

describe('a guardian that falls after the heir (#659)', () => {
	/** A life that ends on the bridge, with the troll slain just before the heir falls, or just after. */
	const life = (late: boolean, guardianId = 'troll', roomId = 'ruined-bridge') => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		for (const id of ['a', 'b']) s.bus.emit('breakable:smashed', { id: `pot-corridor:${id}`, kind: 'pot', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		s.run.pouch = 7;
		const slay = () => {
			s.kingdom.update((k) => void (k.guardians[guardianId] = { met: [1], fought: 1, spared: 0, slain: 1, disposition: 'hostile', lastOutcome: 'slain' } as never));
			s.bus.emit('guardian:resolved', { guardianId, roomId, outcome: 'slain', generation: 1 });
		};
		if (!late) slay();
		s.bus.emit('player:died', { ...died(roomId), sourceId: `${roomId}:${guardianId}` });
		s.bus.emit('relic:dropped', { relicId: 'relic-1', roomId, position: { x: 0, y: 0, z: 0 }, coins: 9 });
		s.run.pouch = 0;
		s.step(HANDOFF_DELAY_S / 2);
		if (late) slay();
		return s;
	};
	const told = (s: ReturnType<typeof setup>) => {
		const { history, inheritedChest, rooms, generation, heir } = s.kingdom.get();
		return { history, note: inheritedChest.note, states: Object.fromEntries(Object.entries(rooms).map(([id, r]) => [id, r.stateId])), generation, heir };
	};

	it.each([['troll', 'ruined-bridge'], ['old-stag', 'guardian-glade']])('is told and answered as if it fell first (%s)', (guardianId, roomId) => {
		const before = life(false, guardianId, roomId);
		const after = life(true, guardianId, roomId);
		for (const s of [before, after]) s.step(HANDOFF_DELAY_S);
		expect(told(after)).toEqual(told(before));
		expect(after.kingdom.get().history).toHaveLength(1);
		expect(after.kingdom.get().history[0]!.coinsLost).toBe(9);
		expect(after.of('run:ended')).toEqual(before.of('run:ended'));
	});

	const slayStag = (s: ReturnType<typeof setup>) => {
		s.kingdom.update((k) => void (k.guardians['old-stag'] = { met: [1], fought: 1, spared: 0, slain: 1, disposition: 'hostile', lastOutcome: 'slain' } as never));
		s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'slain', generation: 1 });
	};

	it('leaves an older heir\'s cape with the ambusher that stayed (#715)', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const grudge = { name: 'Bramblejaw', kind: 'rusher', roomId: 'sunken-path', spawnId: 'danger-stayed', heirName: 'Osric', generation: 0, relicId: 'relic-0' } as const;
		s.kingdom.update((k) => void (k.grudge = { ...grudge }));
		s.bus.emit('player:died', { ...died('guardian-glade'), sourceId: 'guardian-glade:old-stag' });
		s.step(HANDOFF_DELAY_S / 2);
		slayStag(s);
		s.step(HANDOFF_DELAY_S);
		expect(s.kingdom.get().generation).toBe(2);
		expect(s.kingdom.get().grudge).toEqual(grudge);
		expect(s.kingdom.get().inheritedChest.note!.short).not.toContain('Bramblejaw');
	});

	it('gives the cape to a rusher that is weak on a first look at the river, but not to one that always is (#783)', () => {
		const felledBy = (roomId: string, spawnId: string) => {
			const s = setup();
			s.bus.emit('game:ready', { seed: 5 });
			s.kingdom.update((k) => void (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
			s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			s.entities.damageables.add({ id: `${roomId}:${spawnId}`, kind: 'enemy', subkind: 'weak-rusher' } as never);
			s.bus.emit('player:died', { ...died(roomId), sourceId: `${roomId}:${spawnId}` });
			return s.kingdom.get().grudge ?? null;
		};
		expect(felledBy('mill-race', 'race-rusher-1')).toMatchObject({ kind: 'rusher', roomId: 'mill-race', spawnId: 'race-rusher-1' });
		expect(felledBy('otter-holt', 'west-weak')).toBeNull();
	});

	it('gives the cape to a stand-in from a first look that fells its heir once danger has grown to have a caster there (#783)', () => {
		let rooms = 0;
		for (const room of Object.values(ROOMS).filter((r) => r.area === 'river'))
			for (let seed = 1; seed <= 4; seed++) {
				const casters = new Set(spawnsIn(room, 'base', 2, seed).filter((e) => e.kind === 'caster').map((e) => e.id));
				const standIn = spawnsIn(room, 'base', 1, seed).find((e) => e.kind === 'rusher' && casters.has(e.id));
				if (!standIn) continue;
				rooms++;
				const s = setup();
				s.bus.emit('game:ready', { seed });
				s.kingdom.update((k) => {
					k.seed = seed;
					k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' };
					for (const id of DANGER.majorItems) if (dangerLevel(k) < 2) k.items.push(id);
				});
				expect(dangerLevel(s.kingdom.get())).toBe(2);
				s.bus.emit('room:entered', { roomId: room.id, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
				s.entities.damageables.add({ id: `${room.id}:${standIn.id}`, kind: 'enemy', subkind: 'weak-rusher' } as never);
				s.bus.emit('player:died', { ...died(room.id), sourceId: `${room.id}:${standIn.id}` });
				const { grudge } = s.kingdom.get();
				expect(grudge, `${room.id} ${seed}`).toMatchObject({ roomId: room.id });
				expect(thiefSpawn(grudge!, spawnsIn(room, 'base', 2, seed), canReach(room, 'base')), `${room.id} ${seed}: who wears it`).not.toBeNull();
			}
		expect(rooms).toBeGreaterThan(0);
	});

	it.each([
		['who stays with the cape and coins (#715)', 'sunken-path', 'danger-stayed'],
		['and leaves both with the rusher that lives there (#725)', 'mushroom-ring', 'ring-rusher-1'],
	])('still names the ambusher that felled this heir, %s', (_, roomId, spawnId) => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		const id = `${roomId}:danger-wave-1-1`;
		s.entities.damageables.add({ id, kind: 'enemy', subkind: 'weak-rusher' } as never);
		s.run.pouch = 7;
		s.bus.emit('player:died', { ...died(roomId), sourceId: id });
		// As loot/ does on the same event.
		s.kingdom.update((k) => void (k.grudge!.relicId = 'relic-1'));
		s.run.pouch = 0;
		const { name } = s.kingdom.get().grudge!;
		const first = s.kingdom.get().history[0]!.letter;
		s.step(HANDOFF_DELAY_S / 2);
		slayStag(s);
		s.step(HANDOFF_DELAY_S);
		const { grudge, inheritedChest, history } = s.kingdom.get();
		expect(grudge).toMatchObject({ name, kind: 'rusher', roomId, spawnId, generation: 1, relicId: 'relic-1' });
		expect(inheritedChest.note!.short).toContain(name);
		expect(first).toContain(name);
		expect(history[0]!.letter).toContain(name);
	});

	it('is kept by a reload before the handoff', () => {
		const s = life(true);
		const next = setup(s.storage);
		next.bus.emit('game:ready', { seed: 5 });
		const before = life(false);
		before.step(HANDOFF_DELAY_S);
		expect(told(next)).toEqual(told(before));
	});

	it('changes nothing once the next heir is on the card', () => {
		const s = life(false);
		s.step(HANDOFF_DELAY_S);
		const was = structuredClone(told(s));
		s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'slain', generation: 1 });
		expect(told(s)).toEqual(was);
	});
});

describe('a new kingdom, then a reload (#391)', () => {
	const savedKingdom = (s: ReturnType<typeof setup>) => JSON.parse(s.storage.getItem('ana:kingdom:test') ?? 'null');

	it('saves the fresh kingdom on the way out, seed and all, whether or not a deed was unsaved', () => {
		for (const smashFirst of [true, false]) {
			const leave = page();
			const s = setup();
			s.bus.emit('game:ready', { seed: 5 });
			if (smashFirst) s.bus.emit('wall:broken', { id: 'wall', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 } });
			s.kingdom.reset(777);
			expect(savedKingdom(s)).toMatchObject({ seed: 777, generation: 1 });
			leave();
			expect(savedKingdom(s)).toMatchObject({ seed: 777, generation: 1, history: [] });
			expect(savedKingdom(s).systems.generation.deeds ?? {}).toEqual({});
			vi.unstubAllGlobals();
		}
	});
});

describe('the run across a reload (#392)', () => {
	const bank = (s: ReturnType<typeof setup>, amount: number) => s.bus.emit('loot:banked', { amount, bankTotal: amount });
	const lastRun = (s: ReturnType<typeof setup>) => ({ banked: s.kingdom.get().history.at(-1)!.coinsBanked, ms: s.of('run:ended').at(-1)!.durationMs });
	const fall = (s: ReturnType<typeof setup>) => {
		s.bus.emit('player:died', died());
		s.step(HANDOFF_DELAY_S + 0.1);
	};

	it('counts the coins banked and the time played before the reload', () => {
		const leave = page();
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.step(10);
		bank(first, 5);
		first.step(2);
		// loot/ saves before it tells of the bank, so only leaving the page saves the count.
		leave();

		// A new session's clock starts at zero, and may tick before the game is ready.
		const s = setup(first.storage);
		s.step(1);
		s.bus.emit('game:ready', { seed: 5 });
		s.step(5);
		bank(s, 3);
		fall(s);
		expect(lastRun(s).banked).toBe(8);
		expect(lastRun(s).ms).toBeGreaterThan(16_900);
		expect(lastRun(s).ms).toBeLessThan(17_200);
	});

	it('saves the time played on the way out even when nothing else is unsaved', () => {
		const leave = page();
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.step(4);
		leave();
		const s = setup(first.storage);
		s.bus.emit('game:ready', { seed: 5 });
		fall(s);
		expect(lastRun(s).ms).toBeGreaterThan(3_900);
		expect(lastRun(s).ms).toBeLessThan(4_200);
	});

	it('starts the next heir from nothing, on a continue or on a reload at the Continue card', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.step(10);
		bank(first, 5);
		fall(first);
		// Nothing banked or played behind the card is the next heir's.
		bank(first, 9);
		first.step(6);
		first.kingdom.save();

		const reloaded = setup(first.storage);
		reloaded.bus.emit('game:ready', { seed: 5 });
		reloaded.step(1);
		bank(reloaded, 2);
		fall(reloaded);
		expect(reloaded.kingdom.get().history.map((r) => r.coinsBanked)).toEqual([5, 2]);
		expect(lastRun(reloaded).ms).toBeGreaterThan(900);
		expect(lastRun(reloaded).ms).toBeLessThan(1_200);

		first.bus.emit('run:continue', { generation: 2 });
		first.step(1);
		bank(first, 2);
		fall(first);
		expect(first.kingdom.get().history.map((r) => r.coinsBanked)).toEqual([5, 2]);
		expect(lastRun(first).ms).toBeGreaterThan(900);
		expect(lastRun(first).ms).toBeLessThan(1_200);
	});

	it('stops the clock at the death, so a reload mid-handoff reports the same length', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.step(3);
		first.bus.emit('player:died', died());
		first.step(HANDOFF_DELAY_S / 2);
		first.kingdom.save();
		const s = setup(first.storage);
		s.bus.emit('game:ready', { seed: 5 });
		expect(s.of('run:ended')[0]!.durationMs).toBeGreaterThan(2_900);
		expect(s.of('run:ended')[0]!.durationMs).toBeLessThan(3_200);
		// The pending heir's run starts from nothing.
		s.step(1);
		fall(s);
		expect(lastRun(s).ms).toBeLessThan(1_200);
	});

	it('a tab left untouched writes nothing over a newer save when it closes (#403)', () => {
		const savedKingdom = (s: ReturnType<typeof setup>) => JSON.parse(s.storage.getItem('ana:kingdom:test')!) as { generation: number; bank: number };
		// Tab A plays a little, then is left behind: switching away hides it, and that saves.
		const leaveA = page();
		const a = setup();
		a.bus.emit('game:ready', { seed: 5 });
		a.step(2);
		leaveA();
		expect(savedKingdom(a)).toMatchObject({ generation: 1, bank: 0 });

		// Tab B opens the same kingdom, banks and hands over to the next heir.
		const leaveB = page();
		const b = setup(a.storage);
		b.bus.emit('game:ready', { seed: 5 });
		b.step(1);
		b.kingdom.update((k) => void (k.bank += 12));
		b.kingdom.save();
		bank(b, 12);
		fall(b);
		leaveB();
		expect(savedKingdom(b)).toMatchObject({ generation: 2, bank: 12 });

		// A hidden tab doesn't step, so closing A has nothing of its own to save.
		leaveA();
		expect(savedKingdom(a)).toMatchObject({ generation: 2, bank: 12 });
	});

	it('reads an odd run in a hand-edited save as far as it makes sense, and never throws', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		first.kingdom.save();
		const raw = JSON.parse(first.storage.getItem('ana:kingdom:test')!);
		const cases: [unknown, { banked: number; playedS: number }][] = [
			[{ banked: -2, playedS: -99 }, { banked: 0, playedS: 0 }],
			[{ banked: '53', playedS: '12' }, { banked: 0, playedS: 0 }],
			[{ banked: null, playedS: null }, { banked: 0, playedS: 0 }],
			[{ banked: 7, playedS: 'soon' }, { banked: 7, playedS: 0 }],
			[{ banked: Infinity, playedS: 30 }, { banked: 0, playedS: 30 }],
			[{}, { banked: 0, playedS: 0 }],
			[[], { banked: 0, playedS: 0 }],
			[null, { banked: 0, playedS: 0 }],
			['abc', { banked: 0, playedS: 0 }],
			[7, { banked: 0, playedS: 0 }],
			[{ banked: 4, playedS: 30 }, { banked: 4, playedS: 30 }],
		];
		for (const [run, kept] of cases) {
			raw.systems.generation.run = run;
			const odd = new MemoryStorage();
			// JSON has no NaN or Infinity: 1e999 is written as null, as a hand edit to `1e999` reads as Infinity.
			odd.setItem('ana:kingdom:test', JSON.stringify(raw).replace('"banked":null,"playedS":30', '"banked":1e999,"playedS":30'));
			const s = setup(odd);
			s.bus.emit('game:ready', { seed: 5 });
			s.step(1);
			bank(s, 3);
			fall(s);
			expect(lastRun(s).banked, JSON.stringify(run)).toBe(kept.banked + 3);
			expect(lastRun(s).ms, JSON.stringify(run)).toBeGreaterThan(kept.playedS * 1000 + 900);
			expect(lastRun(s).ms, JSON.stringify(run)).toBeLessThan(kept.playedS * 1000 + 1_200);
		}
	});

	it('reads a save from before the run was kept, at the same save version', () => {
		const first = setup();
		first.bus.emit('game:ready', { seed: 5 });
		bank(first, 4);
		first.step(3);
		first.kingdom.save();
		const raw = JSON.parse(first.storage.getItem('ana:kingdom:test')!);
		expect(raw.systems.generation.run).toMatchObject({ banked: 4 });
		expect(raw.version).toBe(KINGDOM_SAVE_VERSION);
		expect(KINGDOM_SAVE_VERSION).toBe(1);
		delete raw.systems.generation.run;
		const old = new MemoryStorage();
		old.setItem('ana:kingdom:test', JSON.stringify(raw));
		const s = setup(old);
		s.bus.emit('game:ready', { seed: 5 });
		s.step(1);
		bank(s, 3);
		fall(s);
		expect(lastRun(s).banked).toBe(3);
		expect(lastRun(s).ms).toBeLessThan(1_200);
	});

	it('starts a new kingdom from nothing', () => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		s.step(8);
		bank(s, 6);
		s.kingdom.reset();
		s.step(1);
		bank(s, 1);
		fall(s);
		expect(lastRun(s).banked).toBe(1);
		expect(lastRun(s).ms).toBeLessThan(1_200);
	});
});

describe('the letter of an heir robbed by their killer (#638)', () => {
	/** Felled by the ring's own rusher with `pouch` coins, and `left` in the pile that loot/ makes of them, at once or `late`. */
	const fall = (pouch: number, left: number, late = false) => {
		const s = setup();
		s.bus.emit('game:ready', { seed: 5 });
		const id = 'mushroom-ring:ring-rusher-1';
		s.entities.damageables.add({ id, kind: 'enemy', subkind: 'rusher' } as never);
		s.run.pouch = pouch;
		s.bus.emit('player:died', { ...died('mushroom-ring'), sourceId: id });
		s.run.pouch = 0;
		if (late) s.step(HANDOFF_DELAY_S / 2);
		if (left) {
			// As loot/ does: the killer gets the pile, and the kingdom is saved before it is told.
			s.kingdom.update((k) => void (k.grudge!.relicId = 'relic-1'));
			s.kingdom.save();
			s.bus.emit('relic:dropped', { relicId: 'relic-1', roomId: 'mushroom-ring', position: { x: 0, y: 0, z: 0 }, coins: left });
		}
		return s;
	};
	const letter = (s: ReturnType<typeof setup>) => s.kingdom.get().history[0]!.letter!;

	it('speaks of coins only when there were some', () => {
		expect(letter(fall(0, 0))).toContain('took my cape. Bring it home.');
		expect(letter(fall(7, 7))).toContain('took my cape and my coins.');
	});

	it.each([['loose ones', false], ['a late kill\'s', true]])('speaks of coins the pouch didn\'t hold: %s', (_, late) => {
		const s = fall(0, 3, late);
		expect(letter(s)).toBe(letter(fall(7, 7)));
		expect(s.kingdom.get().grudge).toMatchObject({ relicId: 'relic-1' });
		// Still true after a reload before the handoff, and in the chest.
		s.step(DT);
		const next = setup(s.storage);
		next.bus.emit('game:ready', { seed: 5 });
		expect(next.kingdom.get().history[0]).toMatchObject({ letter: letter(s), coinsLost: 3 });
		expect(next.kingdom.get().inheritedChest.note!.text).toBe(letter(s));
	});
});

describe('a closed tab (#830)', () => {
	const spawn = { x: 0, y: 0, z: 0 };
	const enter = (s: ReturnType<typeof setup>, roomId: string) => {
		s.entities.currentRoomId = roomId;
		s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: ROOMS[roomId]!.doors[0]!.id, spawn });
	};
	/** An heir past their card, in the chapel by way of the village. */
	function out(storage = new MemoryStorage()) {
		const s = setup(storage, { resume: true });
		s.bus.emit('game:ready', { seed: 5 });
		s.bus.emit('intro:finished', { generation: 1 });
		for (const roomId of ['village', 'chapel']) enter(s, roomId);
		lifeOf(s.kingdom).hearts = 1.5;
		s.kingdom.save();
		return s;
	}
	const back = (s: ReturnType<typeof setup>) => {
		const next = setup(s.storage, { resume: true });
		next.bus.emit('game:ready', { seed: 5 });
		return next;
	};

	it('comes back to the room and the hearts of the same life, with no card', () => {
		const next = back(out());
		expect(next.types()).not.toContain('generation:started');
		expect(next.of('run:started')).toMatchObject([{ generation: 1, resumed: { roomId: 'chapel', hearts: 1.5 } }]);
	});

	it('shows a card that was never read again', () => {
		const s = setup(undefined, { resume: true });
		s.bus.emit('game:ready', { seed: 5 });
		enter(s, 'village');
		lifeOf(s.kingdom).hearts = 3;
		s.kingdom.save();
		expect(back(s).types()).toContain('generation:started');
	});

	it('starts a guardian\'s fight or an ambush over, from the room before it', () => {
		const fights: [(s: ReturnType<typeof setup>) => void, (s: ReturnType<typeof setup>) => void][] = [
			[
				(s) => s.bus.emit('guardian:encountered', { guardianId: 'old-stag', roomId: 'guardian-glade', disposition: 'hostile', generation: 1 }),
				(s) => s.bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 1 }),
			],
			[
				(s) => s.bus.emit('surprise:started', { event: 'ambush', roomId: 'guardian-glade', generation: 1 }),
				(s) => s.bus.emit('surprise:ended', { event: 'ambush', roomId: 'guardian-glade', generation: 1, won: true }),
			],
		];
		for (const [begin, over] of fights) {
			const s = out();
			enter(s, 'guardian-glade');
			begin(s);
			expect(back(s).of('run:started')[0]!.resumed!.roomId).toBe('chapel');
			const won = out();
			enter(won, 'guardian-glade');
			begin(won);
			over(won);
			expect(back(won).of('run:started')[0]!.resumed!.roomId).toBe('guardian-glade');
		}
	});

	it('hands over to the next heir after a death, in the village and with their card', () => {
		const s = out();
		s.bus.emit('player:died', died('chapel'));
		s.step(DT);
		const next = back(s);
		expect(next.kingdom.get().generation).toBe(2);
		expect(next.types()).toContain('generation:started');
		expect(next.of('run:started')[0]!.resumed).toBeUndefined();
	});

	it('starts in the village when the room can\'t be shown', () => {
		const next = back(out());
		next.bus.emit('run:astray', { roomId: 'chapel' });
		next.step(DT);
		expect(next.of('run:started')).toHaveLength(2);
		expect(next.of('run:started')[1]!.resumed).toBeUndefined();
		expect(lifeOf(next.kingdom).at).toBeNull();
	});

	it('gives up on a room that closes the tab three times in a row, but not on one that holds', () => {
		let s = out();
		for (let i = 0; i < 3; i++) {
			s = back(s);
			expect(s.of('run:started')[0]!.resumed).toBeDefined();
		}
		expect(back(s).of('run:started')[0]!.resumed).toBeUndefined();
		s = out();
		for (let i = 0; i < 5; i++) {
			s = back(s);
			expect(s.of('run:started')[0]!.resumed).toBeDefined();
			enter(s, 'chapel');
			s.step(2.1);
		}
	});
});
