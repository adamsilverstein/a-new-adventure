import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { MemoryStorage } from '@core/storage';
import { registerStrings } from '@core/strings';
import { Scene } from 'three';
import { createStorySystem, type StorySlice } from '.';
import { threeGenerations } from './fixtures/three-generations';
import type { Storylet } from './storylets';

registerStrings({ 'room.forest-edge': 'Forest edge', 'room.pot-corridor': 'Pot corridor', 'room.well-yard': 'Well yard' });

const physics = await createPhysics();

function setup(storage = new MemoryStorage(), storylets?: Storylet[]) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 11);
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const entities = new Entities();
	const scene = new Scene();
	const ctx = { bus, kingdom, run: newRunState(), debug: new Debug(), entities, scene, physics } as unknown as GameContext;
	const system = createStorySystem(storylets);
	system.init(ctx);
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const started = () => bus.emit('generation:started', { generation: kingdom.get().generation, heirName: kingdom.get().heir.name, changedRooms: [] });
	return { bus, kingdom, of, started, storage, entities, scene, system };
}

/** A storage holding the three-generation fixture as kingdom `test`. */
function fixtureStorage(): MemoryStorage {
	const storage = new MemoryStorage();
	storage.setItem('ana:kingdom:test', JSON.stringify({ ...threeGenerations(), kingdomId: 'test' }));
	return storage;
}

describe('story system', () => {
	it('opens generation 1 with the once-upon-a-time line', () => {
		const s = setup();
		s.started();
		expect(s.of('storylet:fired')).toEqual([{ storyletId: 'chronicle.once-upon', channel: 'chronicle', roomId: null }]);
		expect(s.of('bark:show')[0]).toMatchObject({ channel: 'chronicle', speaker: null, position: null, text: expect.stringContaining('Aldric') });
	});

	it('holds the line for the village back a few seconds after the fireside tale (#803)', () => {
		const s = setup(undefined, [{ id: 'hello', channel: 'place', when: { here: 'village' }, line: 'story.chronicle.once-upon' }]);
		const enter = () => s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		s.bus.emit('cinematic:started', { id: 'home-telling' });
		enter();
		s.bus.emit('cinematic:ended', { id: 'home-telling' });
		s.system.update!(4.9);
		expect(s.of('storylet:fired')).toHaveLength(0);
		s.system.update!(0.2);
		s.system.update!(10);
		expect(s.of('storylet:fired')).toHaveLength(1);
		enter();
		expect(s.of('storylet:fired')).toHaveLength(2);
	});

	it('tells where the last heir fell on the next generation card', () => {
		const s = setup(fixtureStorage());
		s.started();
		const [line] = s.of('bark:show');
		expect(line?.channel).toBe('chronicle');
		expect(line?.text).toContain('forest edge');
		expect(line?.text).not.toMatch(/\{\w+\}/);
	});

	it('names a place that changed on the card, whichever line wins (QA P6)', () => {
		const storage = new MemoryStorage();
		const save = { ...threeGenerations(), kingdomId: 'test' };
		save.rooms['well-yard'] = { stateId: 'flooded', changedInGeneration: 3, visited: true, cleared: [], scuffs: [] };
		storage.setItem('ana:kingdom:test', JSON.stringify(save));
		const s = setup(storage);
		s.started();
		const [line] = s.of('bark:show');
		expect(line?.text).toContain('well yard');
		expect(line).toMatchObject({ spare: expect.stringMatching(/^The well yard .*changed\.$/) });
		expect(line?.text).not.toContain('Some places');
		expect(line?.text).not.toMatch(/\{\w+\}/);
	});

	it('tells what the card can spare: what has changed (#800)', () => {
		const storage = new MemoryStorage();
		const save = { ...threeGenerations(), kingdomId: 'test' };
		for (const r of Object.values(save.rooms)) r.changedInGeneration = Math.min(r.changedInGeneration, 2);
		save.rooms['thorn-maze'] = { stateId: 'burnt', changedInGeneration: 3, visited: false, cleared: [], scuffs: [] };
		storage.setItem('ana:kingdom:test', JSON.stringify(save));
		const s = setup(storage);
		s.started();
		const [line] = s.of('bark:show') as { text: string; spare?: string }[];
		expect(line?.spare).toBe('Somewhere no heir has been, something has changed.');
		expect(line?.text.endsWith(` ${line.spare}`)).toBe(true);
	});

	it('says nothing about changes when nothing changed at this handoff', () => {
		const storage = new MemoryStorage();
		const save = { ...threeGenerations(), kingdomId: 'test' };
		for (const r of Object.values(save.rooms)) r.changedInGeneration = Math.min(r.changedInGeneration, 2);
		storage.setItem('ana:kingdom:test', JSON.stringify(save));
		const s = setup(storage);
		s.started();
		expect(s.of('bark:show')[0]?.text).not.toMatch(/changed|not as it was/);
	});

	it('shows the same chronicle line again after a reload instead of firing another', () => {
		const storage = fixtureStorage();
		const first = setup(storage);
		first.started();
		const text = first.of('bark:show')[0]?.text;
		const again = setup(storage);
		again.started();
		expect(again.of('storylet:fired')).toEqual([]);
		expect(again.of('bark:show')[0]?.text).toBe(text);
	});

	it('keeps a once storylet fired across reloads', () => {
		const lines: Storylet[] = [
			{ id: 'hello', channel: 'place', when: { here: 'village' }, line: 'story.chronicle.once-upon', once: true },
			{ id: 'later', channel: 'place', when: {}, line: 'story.chronicle.once-upon' },
		];
		// world/ saves right after room:entered.
		const enter = ({ bus, kingdom }: ReturnType<typeof setup>) => {
			bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			kingdom.save();
		};
		const storage = new MemoryStorage();
		const first = setup(storage, lines);
		enter(first);
		expect(first.of('storylet:fired').map((e) => e.storyletId)).toEqual(['hello']);
		const reloaded = setup(storage, lines);
		enter(reloaded);
		expect(reloaded.of('storylet:fired').map((e) => e.storyletId)).toEqual(['later']);
		expect(reloaded.kingdom.slice<StorySlice>('story', () => ({ fired: {}, chronicle: null })).fired.hello).toEqual({ count: 1, lastGeneration: 1 });
	});

	it('points at the lit waystone once, on the doorstep, and not before it is lit (#334)', () => {
		const s = setup(fixtureStorage());
		const enter = () => {
			s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.of('storylet:fired').map((e) => e.storyletId);
		};
		// A broken seal alone says nothing: the stones stay dark while the river is shut.
		s.kingdom.update((k) => void (k.seals['seal-stone'] = { broken: true, generation: 2, heirName: 'Brenna', outcome: 'spared' }));
		expect(enter()).not.toContain('place.waystone');
		s.kingdom.update((k) => void (k.waystones['village-square'] = { lit: true, generation: 2 }));
		expect(enter().filter((id) => id === 'place.waystone')).toHaveLength(1);
		expect(s.of('bark:show').at(-1)).toMatchObject({ text: 'The waystone by the doorstep is lit. It leads to the seal, and the river lies beyond.', speaker: null });
		expect(enter().filter((id) => id === 'place.waystone')).toHaveLength(1);
	});

	it('says the waystone leads to the mushroom ring, once, until it leads to the seal (#802)', () => {
		const said = (sealed: boolean) => {
			const s = setup(fixtureStorage());
			s.kingdom.update((k) => {
				for (const id of ['village-square', 'mushroom-ring', ...(sealed ? ['seal-stone'] : [])]) k.waystones[id] = { lit: true, generation: 2 };
			});
			for (let i = 0; i < 2; i++) s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.of('storylet:fired').filter((e) => e.storyletId === 'place.waystone-ring').length;
		};
		expect(said(false)).toBe(1);
		expect(said(true)).toBe(0);
	});

	it('says the danger has grown, once a level, on the doorstep (#569)', () => {
		const s = setup();
		const enter = () => {
			s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.of('storylet:fired').map((e) => e.storyletId).filter((id) => id.startsWith('place.danger'));
		};
		expect(enter()).toEqual([]);
		s.kingdom.update((k) => void (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'spared' }));
		expect(enter()).toEqual(['place.danger-1']);
		expect(enter()).toEqual(['place.danger-1']);
		s.kingdom.update((k) => void k.items.push('ember-charm', 'ancestor-blade'));
		expect(enter()).toEqual(['place.danger-1', 'place.danger-2']);
	});

	it("says a living heir's own pouch is theirs, and keeps the fallen heir's line for a pouch one left (#417)", () => {
		const enter = (s: ReturnType<typeof setup>, roomId: string) => {
			s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.of('bark:show').at(-1)?.text;
		};
		// Generation 1 after a reload: loot/ set the pouch down where the heir stood. Nobody has fallen.
		const own = setup();
		own.kingdom.update((k) => void k.relics.push({ id: 'relic-1-left', roomId: 'village', position: { x: 2, y: 0, z: 0 }, coins: 36, generation: 1, heirName: 'Aldric' }));
		expect(enter(own, 'village')).toBe('Your pouch waits here, just where you left it.');
		expect(own.of('storylet:fired').map((e) => e.storyletId)).toEqual(['place.pouch-here']);

		// Generation 3, and Brenna's pouch from generation 2. Moved to a room with no line about her fall, which would outrank this one.
		const fallen = setup(fixtureStorage());
		fallen.kingdom.update((k) => void (k.relics[0]!.roomId = 'well-yard'));
		expect(enter(fallen, 'well-yard')).toBe("Something of the family's glints here, left by a fallen heir.");
		expect(fallen.of('storylet:fired').map((e) => e.storyletId)).not.toContain('place.pouch-here');

		// The heir's own pouch beside a fallen heir's in one room: the fall is the news.
		const both = setup(fixtureStorage());
		both.kingdom.update((k) => {
			k.relics[0]!.roomId = 'well-yard';
			k.relics.push({ id: 'relic-3-left', roomId: 'well-yard', position: { x: 2, y: 0, z: 0 }, coins: 12, generation: k.generation, heirName: k.heir.name });
		});
		expect(enter(both, 'well-yard')).toBe("Something of the family's glints here, left by a fallen heir.");
		expect(both.of('storylet:fired').map((e) => e.storyletId)).not.toContain('place.pouch-here');
	});

	it("says nothing of the heir's own pouch when they land on it, as it is taken up at once (#420 review)", () => {
		const s = setup();
		s.kingdom.update((k) => void k.relics.push({ id: 'relic-1-left', roomId: 'village', position: { x: 0.8, y: 0, z: 0.6 }, coins: 36, generation: 1, heirName: 'Aldric' }));
		s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		expect(s.of('storylet:fired').map((e) => e.storyletId)).not.toContain('place.pouch-here');
	});

	it('picks the same tied line for the same kingdom', () => {
		const text = () => {
			const s = setup(fixtureStorage());
			s.started();
			return s.of('bark:show')[0]?.text;
		};
		expect(text()).toBe(text());
	});

	it('forgets what it fired when the kingdom resets', () => {
		const s = setup();
		s.started();
		s.kingdom.reset();
		s.started();
		expect(s.of('storylet:fired').map((e) => e.storyletId)).toEqual(['chronicle.once-upon', 'chronicle.once-upon']);
	});

	it('skips a line whose place is unknown rather than showing a raw placeholder', () => {
		const storage = new MemoryStorage();
		const save = new KingdomStore(storage, new EventBus<GameEvents>(), 'test', 11);
		save.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Brenna', generation: 2 };
			k.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: null, coinsBanked: 0, coinsLost: 0 });
		});
		save.save();
		const s = setup(storage);
		s.started();
		expect(s.of('bark:show').map((b) => b.text)).toEqual(['Aldric did not come home. Now Brenna takes up the sword.']);
	});
});

describe('village witnesses', () => {
	const enter = ({ bus }: ReturnType<typeof setup>, roomId: string, stateId = 'base') =>
		bus.emit('room:entered', { roomId, stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	const talkTo = (s: ReturnType<typeof setup>, id: string) => s.entities.interactables.all().find((i) => i.id.endsWith(`npc:${id}`))!.interact();

	it('places a witness on room entry and clears them on exit', () => {
		const s = setup();
		enter(s, 'village');
		const npc = s.entities.interactables.all().find((i) => i.id === 'village:npc:child');
		expect(npc).toMatchObject({ prompt: 'prompt.talk', roomId: 'village' });
		expect(s.scene.getObjectByName('npc:child')).toBeDefined();
		s.bus.emit('room:exited', { roomId: 'village' });
		expect(s.entities.interactables.all()).toEqual([]);
		expect(s.scene.getObjectByName('npc:child')).toBeUndefined();
	});

	it('talking emits npc:talked and a bark from the witness, above their head', () => {
		const s = setup();
		enter(s, 'village');
		talkTo(s, 'child');
		expect(s.of('npc:talked')).toEqual([{ npcId: 'child', roomId: 'village' }]);
		const [bark] = s.of('bark:show');
		expect(bark).toMatchObject({ channel: 'bark', speaker: 'Pip', position: { x: -1.5, z: 5 } });
		expect(bark!.position!.y).toBeGreaterThan(1);
		expect(bark!.durationMs).toBeGreaterThanOrEqual(2500);
	});

	it('after a death in the well yard, the elder names it', () => {
		const storage = new MemoryStorage();
		const save = new KingdomStore(storage, new EventBus<GameEvents>(), 'test', 11);
		save.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Brenna', generation: 2 };
			k.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'well-yard', coinsBanked: 0, coinsLost: 0 });
		});
		save.save();
		const s = setup(storage);
		enter(s, 'village');
		talkTo(s, 'elder');
		const bark = s.of('bark:show').find((b) => b.speaker === 'Old Maren');
		expect(bark?.text).toContain('well yard');
		expect(bark?.text).toContain('Aldric');
	});

	it('a witness talking is answered once, not again through npc:talked', () => {
		const s = setup();
		enter(s, 'village');
		talkTo(s, 'child');
		expect(s.of('bark:show')).toHaveLength(1);
	});

	it("answers a talker another system owns (the troll, #278) above its interactable, matched on its id", () => {
		const troll: Storylet = { id: 'troll.wary', channel: 'bark', when: { npc: 'troll', 'guardian:troll:paid': 1 }, line: 'test.troll.wary', speaker: 'test.troll' };
		registerStrings({ 'test.troll.wary': '{trollPayer} paid. Will you?', 'test.troll': 'Old Tollan' });
		const storage = new MemoryStorage();
		const save = new KingdomStore(storage, new EventBus<GameEvents>(), 'test', 11);
		save.update((k) => {
			k.generation = 2;
			k.guardians.troll = { met: [1], fought: 0, spared: 0, slain: 0, paid: 1, gifted: false, lastOutcome: 'paid', disposition: 'wary', deeds: [{ generation: 1, heirName: 'Aldric', outcome: 'paid' }] };
		});
		save.save();
		const s = setup(storage, [troll]);
		s.entities.interactables.add({ id: 'ruined-bridge:npc:troll', roomId: 'ruined-bridge', position: () => ({ x: 0, y: 3, z: 5 }), radius: 7, prompt: 'prompt.talk', enabled: () => true, interact: () => {} });
		s.bus.emit('npc:talked', { npcId: 'troll', roomId: 'ruined-bridge' });
		expect(s.of('bark:show')).toEqual([expect.objectContaining({ id: 'troll.wary', text: 'Aldric paid. Will you?', speaker: 'Old Tollan', position: { x: 0, y: 3.5, z: 5 } })]);
	});

	describe("the troll's fight (#282)", () => {
		const lines: Storylet[] = [
			{ id: 'troll.hello', channel: 'bark', when: { npc: 'troll' }, line: 'test.troll.hello', speaker: 'test.troll' },
			{ id: 'troll.fight', channel: 'bark', when: { npc: 'troll', moment: 'fight' }, line: 'test.troll.fight', speaker: 'test.troll' },
			{ id: 'troll.stuck', channel: 'bark', when: { npc: 'troll', moment: 'stuck' }, line: 'test.troll.stuck', speaker: 'test.troll' },
			{ id: 'troll.yield', channel: 'bark', when: { npc: 'troll', moment: 'yield' }, line: 'test.troll.yield', speaker: 'test.troll' },
		];
		registerStrings({ 'test.troll.hello': 'Hello.', 'test.troll.fight': 'Right.', 'test.troll.stuck': 'Stuck.', 'test.troll.yield': 'Enough.', 'test.troll': 'Old Tollan' });
		const at = { x: 1, y: 1, z: 4 };
		const ids = (s: ReturnType<typeof setup>) => s.of('bark:show').map((b) => b.id);

		it('says a line as the fight starts, when its club sticks and when it yields, once a visit each', () => {
			const s = setup(new MemoryStorage(), lines);
			s.entities.currentRoomId = 'ruined-bridge';
			s.bus.emit('enemy:hit', { id: 'ruined-bridge:troll', kind: 'troll', amount: 1, remaining: 39, position: at, direction: { x: 0, y: 0, z: 1 } });
			s.bus.emit('enemy:hit', { id: 'ruined-bridge:troll', kind: 'troll', amount: 1, remaining: 38, position: at, direction: { x: 0, y: 0, z: 1 } });
			s.bus.emit('fx:sound', { cue: 'troll-stuck', position: at });
			s.bus.emit('fx:sound', { cue: 'troll-stuck', position: at });
			s.bus.emit('guardian:yielded', { guardianId: 'troll', roomId: 'ruined-bridge', position: at });
			expect(ids(s)).toEqual(['troll.fight', 'troll.stuck', 'troll.yield']);
			expect(s.of('bark:show')[0]).toMatchObject({ speaker: 'Old Tollan', position: { x: 1, y: 3.5, z: 4 } });
			// The heir has a choice to read as well as its last line.
			expect(s.of('bark:show')[2]!.durationMs).toBeGreaterThanOrEqual(7000);
			// Once it is slain or spared, the plea goes, and only the once.
			expect(s.of('bark:hide')).toEqual([]);
			s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'slain', generation: 1 });
			s.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'slain', generation: 1 });
			expect(s.of('bark:hide')).toEqual([{ id: 'troll.yield' }]);
		});

		it('starts the fight on its first wind-up too, and says nothing when no moment line is left', () => {
			const s = setup(new MemoryStorage(), lines.filter((l) => l.id !== 'troll.stuck'));
			s.entities.currentRoomId = 'ruined-bridge';
			s.bus.emit('fx:sound', { cue: 'troll-heave', position: at });
			s.bus.emit('fx:sound', { cue: 'troll-stuck', position: at });
			expect(ids(s)).toEqual(['troll.fight']);
		});

		it('tells a fight the heir started with a swing from one they started with a step (#334)', () => {
			const by: Storylet[] = [
				{ id: 'troll.swing', channel: 'bark', when: { npc: 'troll', moment: 'fight', fightBy: 'swing' }, line: 'test.troll.fight', speaker: 'test.troll' },
				{ id: 'troll.step', channel: 'bark', when: { npc: 'troll', moment: 'fight', fightBy: 'step' }, line: 'test.troll.fight', speaker: 'test.troll' },
			];
			const swung = setup(new MemoryStorage(), by);
			swung.entities.currentRoomId = 'ruined-bridge';
			swung.bus.emit('enemy:hit', { id: 'ruined-bridge:troll', kind: 'troll', amount: 1, remaining: 39, position: at, direction: { x: 0, y: 0, z: 1 } });
			swung.bus.emit('fx:sound', { cue: 'troll-heave', position: at });
			expect(ids(swung)).toEqual(['troll.swing']);
			const stepped = setup(new MemoryStorage(), by);
			stepped.entities.currentRoomId = 'ruined-bridge';
			stepped.bus.emit('fx:sound', { cue: 'troll-heave', position: at });
			stepped.bus.emit('enemy:hit', { id: 'ruined-bridge:troll', kind: 'troll', amount: 1, remaining: 39, position: at, direction: { x: 0, y: 0, z: 1 } });
			expect(ids(stepped)).toEqual(['troll.step']);
		});

		it('says the moments again on a later visit, and ignores other enemies', () => {
			const s = setup(new MemoryStorage(), lines.map((l) => ({ ...l, cooldown: 0 })));
			s.entities.currentRoomId = 'ruined-bridge';
			s.bus.emit('enemy:hit', { id: 'reed-shallows:caster', kind: 'caster', amount: 1, remaining: 1, position: at, direction: { x: 0, y: 0, z: 1 } });
			s.bus.emit('fx:sound', { cue: 'troll-grunt', position: at });
			s.bus.emit('room:exited', { roomId: 'ruined-bridge' });
			s.bus.emit('fx:sound', { cue: 'troll-grunt', position: at });
			expect(ids(s)).toEqual(['troll.fight', 'troll.fight']);
		});
	});

	it('Tollan calls after an heir who ran by him, once, and to nobody who settled with him (#801)', () => {
		const crossed = (outcome: 'paid' | 'spared' | null, change: { from?: string; broken?: boolean } = {}) => {
			const s = setup();
			s.kingdom.update((k) => {
				k.guardians.troll = { met: [1], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: outcome, disposition: outcome === 'spared' ? 'friendly' : 'wary', deeds: outcome ? [{ generation: 1, heirName: 'Aldric', outcome }] : [] };
				if (change.broken) k.seals['river-seal'] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'paid' };
			});
			for (let i = 0; i < 3; i++) s.bus.emit('room:entered', { roomId: 'river-seal', stateId: 'base', fromRoomId: change.from ?? 'ruined-bridge', doorId: 'south', spawn: { x: 0, y: 0, z: 0 } });
			return s.of('bark:show').filter((b) => b.id.startsWith('troll.past'));
		};
		const called = crossed(null);
		expect(called).toHaveLength(1);
		expect(called[0]).toMatchObject({ speaker: 'Old Tollan', position: null });
		expect(crossed('paid')).toEqual([]);
		expect(crossed('spared')).toEqual([]);
		expect(crossed(null, { broken: true })).toEqual([]);
		// By the ford nobody passes him.
		expect(crossed(null, { from: 'old-ford' })).toEqual([]);
	});

	it('says a topical line once a generation, then falls back to small talk', () => {
		const s = setup();
		enter(s, 'village');
		for (let i = 0; i < 4; i++) talkTo(s, 'elder');
		const ids = s.of('storylet:fired').map((e) => e.storyletId);
		expect(ids.filter((id) => id === 'elder.oath' || id === 'elder.oath-gate')).toHaveLength(2);
		expect(ids.slice(2).every((id) => id.startsWith('elder.hello'))).toBe(true);
	});
});
