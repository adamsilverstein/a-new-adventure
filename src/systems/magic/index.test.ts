import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Entities, type Damageable } from '@core/entities';
import { MemoryStorage } from '@core/storage';
import { t } from '@core/strings';
import { noMods } from '@core/types';
import { Scene } from 'three';
import { createMagicSystem } from '.';
import { ROOMS } from '../world/rooms';
import { RIVER_SHRINE_POOL, SHRINE_POOL } from './rules';

const GAUNTLETS = 'founders-gauntlets';

function setup(storage = new MemoryStorage(), kingdomId = 'test') {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, kingdomId, 5);
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const debug = new Debug();
	const entities = new Entities();
	entities.currentRoomId = 'village';
	const time = { elapsed: 0 };
	const ctx = { bus, kingdom, debug, entities, time, scene: new Scene() } as unknown as GameContext;
	const system = createMagicSystem();
	system.init(ctx);
	const step = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds * 60); i++) {
			time.elapsed += 1 / 60;
			system.update?.(1 / 60);
		}
	};
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const start = (generation = kingdom.get().generation) => bus.emit('run:started', { runId: `run-${generation}`, generation, heirName: kingdom.get().heir.name });
	const grant = (itemId: string, source: GameEvents['item:granted']['source'] = 'chest') => bus.emit('item:granted', { itemId, source });
	const offer = () => (debug.snapshot().magic as { offer: string | null }).offer;
	const cast = () => bus.emit('player:cast', { spellId: 'ember', origin: { x: 0, y: 0.85, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
	const snapshot = () => debug.snapshot().magic as { shrineTaken: boolean; cooldownLeftMs: number; bolts: unknown[] };
	const pot = (x: number) => {
		const d: Damageable = { id: `village:pot-${x}`, team: 'neutral', kind: 'breakable', subkind: 'pot', roomId: 'village', radius: 0.4, maxHealth: 1, health: 1, position: () => ({ x, y: 0.4, z: 0 }) };
		entities.damageables.add(d);
		return d;
	};
	const foe = (id: string, x: number, z: number, roomId = 'village') => {
		const d: Damageable = { id, team: 'enemy', kind: 'enemy', subkind: 'rusher', roomId, radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x, y: 0.5, z }) };
		entities.damageables.add(d);
		return d;
	};
	const shrine = () => bus.emit('chest:opened', { chestId: 'shrine', kind: 'shrine', roomId: 'mushroom-ring', position: { x: 0, y: 0, z: 0 } });
	const riverShrine = () => bus.emit('chest:opened', { chestId: 'shrine', kind: 'shrine', roomId: 'heron-island', position: { x: 0, y: 0, z: 0 } });
	const river = () => debug.snapshot().magic as { riverOffer: string | null; riverShrineTaken: boolean; shrineTaken: boolean };
	return { bus, kingdom, log, of, start, grant, offer, storage, step, cast, snapshot, pot, foe, shrine, riverShrine, river, entities };
}

describe('magic system', () => {
	it('announces neutral mods on run:started with no items', () => {
		const s = setup();
		s.start();
		expect(s.of('magic:changed')).toEqual([{ items: [], stacks: {}, mods: noMods() }]);
	});

	it('records a grant in items and finds, then announces the new stacks', () => {
		const s = setup();
		s.start();
		s.bus.emit('room:entered', { roomId: 'ember-hollow', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		s.grant('ember-charm');
		// The bus log keeps emit order (onAny sees nested emits first).
		expect(s.bus.log.slice(-3).map((e) => e.type)).toEqual(['item:granted', 'kingdom:saved', 'magic:changed']);
		expect(s.kingdom.get().items).toEqual(['ember-charm']);
		expect(s.kingdom.get().finds).toEqual([{ itemId: 'ember-charm', generation: 1, heirName: 'Aldric', roomId: 'ember-hollow', source: 'chest' }]);
		const changed = s.of('magic:changed').at(-1)!;
		expect(changed.stacks).toEqual({ 'ember-charm': 1 });
		expect(changed.mods.spell).toMatchObject({ id: 'ember', cooldownMs: 1200 });
	});

	it('keeps items distinct and counts copies from finds', () => {
		const s = setup();
		s.start();
		s.grant('lodestone', 'shrine');
		s.grant('lodestone', 'shrine');
		expect(s.kingdom.get().items).toEqual(['lodestone']);
		expect(s.kingdom.get().finds).toHaveLength(2);
		expect(s.of('magic:changed').at(-1)!.stacks).toEqual({ lodestone: 2 });
		expect(s.of('magic:changed').at(-1)!.mods.magnetRadius).toBeCloseTo(1.8);
	});

	it('counts the inherited gauntlets once however many heirs reopen the chest', () => {
		const s = setup();
		s.start();
		s.grant(GAUNTLETS, 'inherited-chest');
		s.kingdom.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Bren', generation: 2 };
		});
		s.start(2);
		s.grant(GAUNTLETS, 'inherited-chest');
		expect(s.kingdom.get().items).toEqual([GAUNTLETS]);
		expect(s.kingdom.get().finds).toHaveLength(1);
		expect(s.of('magic:changed').at(-1)).toMatchObject({ stacks: { [GAUNTLETS]: 1 }, mods: { smashRadius: 1.5, smashDamage: 1 } });
	});

	it('persists grants, so a reload announces the same stacks', () => {
		const s = setup();
		s.start();
		s.grant(GAUNTLETS, 'inherited-chest');
		const reloaded = setup(s.storage);
		reloaded.start();
		expect(reloaded.of('magic:changed')).toEqual([{ items: [GAUNTLETS], stacks: { [GAUNTLETS]: 1 }, mods: { ...noMods(), smashRadius: 1.5, smashDamage: 1 } }]);
	});

	it('backfills the M1 save fixture so the gauntlets stack 1', () => {
		// An M1 save: the gauntlets in items, from before finds existed.
		const m1 = {
			version: 1,
			kingdomId: 'm1',
			seed: 42,
			generation: 3,
			heir: { name: 'Bren', generation: 3 },
			rooms: {},
			bank: 120,
			inheritedChest: { itemId: GAUNTLETS, note: { text: 'Hit harder.', author: 'Aldric' }, opened: false },
			relics: [],
			items: [GAUNTLETS],
			history: [{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'dash-gap', coinsBanked: 0, coinsLost: 30 }],
			systems: { generation: { pending: null } },
		};
		const storage = new MemoryStorage();
		storage.setItem('ana:kingdom:m1', JSON.stringify(m1));
		const s = setup(storage, 'm1');
		s.start();
		expect(s.kingdom.get().finds).toEqual([{ itemId: GAUNTLETS, generation: 1, heirName: 'Aldric', roomId: null, source: 'inherited-chest' }]);
		expect(s.of('magic:changed')[0]).toMatchObject({ items: [GAUNTLETS], stacks: { [GAUNTLETS]: 1 }, mods: { smashRadius: 1.5, smashDamage: 1 } });
		// The backfill is saved, and Bren reopening the chest adds no second copy.
		expect(JSON.parse(storage.getItem('ana:kingdom:m1')!).finds).toHaveLength(1);
		s.grant(GAUNTLETS, 'inherited-chest');
		expect(s.of('magic:changed').at(-1)!.stacks).toEqual({ [GAUNTLETS]: 1 });
	});

	it('fixes the shrine offer per generation, even after the family gains items', () => {
		const s = setup();
		s.start();
		const first = s.offer();
		expect(SHRINE_POOL).toContain(first);
		s.grant(first!, 'shrine');
		s.start();
		expect(s.offer()).toBe(first);
		expect(setup(s.storage).offer()).toBe(first);
	});

	it('gives the same family the same offer', () => {
		const a = setup(new MemoryStorage(), 'a');
		const b = setup(new MemoryStorage(), 'b');
		a.start();
		b.start();
		expect(a.offer()).toBe(b.offer());
	});

	it('registers a name for every item', () => {
		setup();
		for (const id of [GAUNTLETS, ...SHRINE_POOL, 'ancestor-blade']) expect(t(`item.${id}`)).not.toBe(`item.${id}`);
	});

	it('ignores Cast until the family has a spell', () => {
		const s = setup();
		s.start();
		s.cast();
		expect(s.of('spell:cast')).toEqual([]);
	});

	it('fires Ember on Cast, then ignores Cast inside the cooldown', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.cast();
		expect(s.of('spell:cast')).toHaveLength(1);
		expect(s.of('spell:cast')[0]).toMatchObject({ spellId: 'ember', cooldownMs: 1200, direction: { x: 1, y: 0, z: 0 } });
		s.step(0.6);
		s.cast();
		expect(s.of('spell:cast')).toHaveLength(1);
		expect(s.snapshot().cooldownLeftMs).toBeGreaterThan(500);
		s.step(0.65);
		s.cast();
		expect(s.of('spell:cast')).toHaveLength(2);
	});

	it('bursts on the first thing in its path with the spell\'s damage and radius', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.pot(4);
		s.pot(6);
		s.cast();
		s.step(1);
		const attacks = s.of('spell:attack');
		expect(attacks).toHaveLength(1);
		expect(attacks[0]).toMatchObject({ spellId: 'ember', damage: 2, radius: 0.6, burns: true });
		expect(attacks[0]!.origin.x).toBeGreaterThan(3);
		expect(attacks[0]!.origin.x).toBeLessThan(4);
		expect(s.snapshot().bolts).toEqual([]);
	});

	it('stacks a second Ember charm into a bigger burst', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.grant('ember-charm', 'shrine');
		s.pot(3);
		s.cast();
		s.step(1);
		expect(s.of('spell:attack')[0]!.damage).toBeCloseTo(3.2);
		expect(s.of('spell:attack')[0]!.radius).toBeCloseTo(0.96);
	});

	it('fizzles at range with nothing to hit', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.cast();
		s.step(2);
		expect(s.of('spell:attack')).toEqual([]);
		expect(s.snapshot().bolts).toEqual([]);
	});

	it('the ember-hollow chest grants the Ember charm once per family', () => {
		const s = setup();
		s.start();
		const open = () => s.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } });
		open();
		open();
		expect(s.of('item:granted')).toEqual([{ itemId: 'ember-charm', source: 'chest', stack: 1 }]);
		s.bus.emit('chest:opened', { chestId: 'chest', kind: 'normal', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		expect(s.of('item:granted')).toHaveLength(1);
	});

	it('the shrine grants its offer once per generation, with the new stack', () => {
		const s = setup();
		s.start();
		const offer = s.offer()!;
		s.shrine();
		s.shrine();
		expect(s.of('item:granted')).toEqual([{ itemId: offer, source: 'shrine', stack: 1 }]);
		expect(s.snapshot().shrineTaken).toBe(true);

		s.kingdom.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Bren', generation: 2 };
		});
		s.start(2);
		expect(s.snapshot().shrineTaken).toBe(false);
		s.shrine();
		expect(s.of('item:granted')).toHaveLength(2);
		// It favours what the family has fewest of, so generation 2 gets something else.
		expect(s.of('item:granted')[1]!.itemId).not.toBe(offer);
	});

	it('the forest shrine makes good a charm the family never took, once the waystone leads past its chest (#802)', () => {
		const offers = (reached: boolean, charm: boolean) => {
			const out = new Set<string>();
			for (let generation = 2; generation <= 12; generation++) {
				const s = setup();
				s.kingdom.update((k) => void (k.generation = generation));
				if (charm) s.grant('ember-charm', 'chest');
				if (reached) s.kingdom.visit('guardian-glade');
				s.start();
				out.add(s.offer()!);
			}
			return out;
		};
		expect([...offers(true, false)]).toEqual(['ember-charm']);
		expect(offers(true, true)).not.toContain('ember-charm');
		expect(offers(false, false).size).toBeGreaterThan(1);
	});

	it('the shrine offers stack 2 once the family owns one of everything it offers', () => {
		const s = setup();
		s.start();
		for (const id of SHRINE_POOL) s.grant(id);
		s.kingdom.update((k) => {
			k.generation = 2;
			k.heir = { name: 'Bren', generation: 2 };
		});
		s.start(2);
		s.shrine();
		expect(s.of('item:granted').at(-1)).toMatchObject({ source: 'shrine', stack: 2 });
		expect(s.of('magic:changed').at(-1)!.stacks[s.offer()!]).toBe(2);
	});

	it('the shrine before the stag rests an heir who needs it, one heart, once each (#806)', () => {
		const s = setup();
		const heir: Damageable = { id: 'player', team: 'player', kind: 'player', subkind: 'heir', roomId: 'mushroom-ring', radius: 0.35, maxHealth: 3, health: 3, position: () => ({ x: 0, y: 0, z: 1 }) };
		s.entities.damageables.add(heir);
		s.bus.on('heal:request', ({ amount }) => (heir.health = Math.min(heir.maxHealth, heir.health + amount)));
		const enter = (roomId: string) => {
			s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.entities.interactables.get(`${roomId}:shrine`)!;
		};
		s.start();
		const shrine = enter('mushroom-ring');
		expect(shrine).toMatchObject({ prompt: 'prompt.shrine', labelled: true });
		shrine.interact();
		// Whole: nothing to mend yet, so the rest is kept.
		expect(s.of('heal:request')).toEqual([]);
		expect(shrine.enabled()).toBe(false);
		heir.health = 0.5;
		expect(shrine.enabled()).toBe(true);
		expect(shrine.prompt).toBe('prompt.rest');
		shrine.interact();
		expect(s.of('heal:request')).toEqual([{ amount: 1, sourceId: 'rest:mushroom-ring' }]);
		expect(shrine.enabled()).toBe(false);

		// The next heir comes hurt: one press gives both.
		s.kingdom.update((k) => void (k.generation = 2));
		s.start(2);
		const next = enter('mushroom-ring');
		next.interact();
		expect(s.of('item:granted')).toHaveLength(2);
		expect(s.of('heal:request')).toHaveLength(2);
		expect(next.enabled()).toBe(false);

		// The river's shrine has its item only.
		enter('heron-island').interact();
		expect(s.of('heal:request')).toHaveLength(2);
	});

	it('the cold fire at the bridge foot rests an heir once, but never in a fight, and burns on for them (#806)', () => {
		const s = setup();
		const body = (id: string, team: 'player' | 'enemy', health: number): Damageable => ({ id, team, kind: team === 'enemy' ? 'enemy' : 'player', subkind: 'x', roomId: 'bridge-foot', radius: 0.35, maxHealth: 3, health, position: () => ({ x: 0, y: 0, z: 1 }) });
		const heir = body('player', 'player', 3);
		s.entities.damageables.add(heir);
		s.bus.on('heal:request', ({ amount }) => (heir.health = Math.min(heir.maxHealth, heir.health + amount)));
		const lit: boolean[] = [];
		s.bus.on('fire:light', ({ roomId, blockId, fresh }) => {
			expect([roomId, blockId]).toEqual(['bridge-foot', 'fire-ring']);
			lit.push(fresh);
		});
		const enter = (stateId = 'base') => {
			s.bus.emit('room:entered', { roomId: 'bridge-foot', stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			return s.entities.interactables.get('bridge-foot:fire-ring')!;
		};
		s.start();
		const fire = enter();
		expect(fire).toMatchObject({ prompt: 'prompt.rest', labelled: true });
		// Whole: the rest is kept.
		expect(fire.enabled()).toBe(false);
		heir.health = 1;
		expect(fire.enabled()).toBe(true);

		// Not with a foe up, nor from the first sign of an ambush to its end.
		const foe = body('bridge-foot:a', 'enemy', 1);
		s.entities.damageables.add(foe);
		expect(fire.enabled()).toBe(false);
		fire.interact();
		foe.health = 0;
		for (const end of ['surprise:called-off', 'surprise:ended'] as const) {
			s.bus.emit('surprise:warned', { event: 'ambush', roomId: 'bridge-foot', seconds: 2 });
			expect(fire.enabled()).toBe(false);
			if (end === 'surprise:ended') s.bus.emit(end, { event: 'ambush', roomId: 'bridge-foot', generation: 1, won: true });
			else s.bus.emit(end, { event: 'ambush', roomId: 'bridge-foot' });
			expect(fire.enabled()).toBe(true);
		}
		expect(lit).toEqual([]);

		fire.interact();
		fire.interact();
		expect(s.of('heal:request')).toEqual([{ amount: 1, sourceId: 'rest:bridge-foot' }]);
		expect(heir.health).toBe(2);
		expect(fire.enabled()).toBe(false);
		expect(lit).toEqual([true]);

		// Back later, it still burns; the next heir finds it cold, whatever became of the troll.
		expect(enter().enabled()).toBe(false);
		expect(lit).toEqual([true, false]);
		s.kingdom.update((k) => void (k.generation = 2));
		s.start(2);
		for (const state of ['garden', 'cairn']) expect(enter(state).enabled()).toBe(true);
		expect(lit).toEqual([true, false]);
	});

	it('makes the shrine prop usable once per generation', () => {
		// Forest rooms A (#86) places the shrine; until it merges, add one to the stub for this test.
		const props = ROOMS['mushroom-ring']!.states.base!.props;
		const added = !props.some((p) => p.id === 'shrine');
		if (added) props.push({ id: 'shrine', kind: 'shrine', x: 0, z: -1 });
		const { x, z } = props.find((p) => p.id === 'shrine')!;
		try {
			const s = setup();
			s.start();
			s.bus.emit('room:entered', { roomId: 'mushroom-ring', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			const shrine = s.entities.interactables.get('mushroom-ring:shrine')!;
			expect(shrine).toMatchObject({ roomId: 'mushroom-ring', prompt: 'prompt.shrine' });
			expect(shrine.enabled()).toBe(true);
			shrine.interact();
			expect(s.of('chest:opened')).toEqual([{ chestId: 'shrine', kind: 'shrine', roomId: 'mushroom-ring', position: { x, y: 0, z } }]);
			expect(s.of('item:granted')).toEqual([{ itemId: s.offer(), source: 'shrine', stack: 1 }]);
			expect(shrine.enabled()).toBe(false);
			s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
			expect(s.entities.interactables.get('mushroom-ring:shrine')).toBeUndefined();
		} finally {
			if (added) props.pop();
		}
	});

	it('the river shrine grants a river item, once per generation, apart from the forest shrine', () => {
		const s = setup();
		s.start();
		const offer = s.river().riverOffer!;
		expect(RIVER_SHRINE_POOL).toContain(offer);
		s.riverShrine();
		s.riverShrine();
		expect(s.of('item:granted')).toEqual([{ itemId: offer, source: 'shrine', stack: 1 }]);
		expect(s.river()).toMatchObject({ riverShrineTaken: true, shrineTaken: false });
		// The forest shrine still gives its own this generation.
		s.shrine();
		expect(s.of('item:granted')).toHaveLength(2);
		expect(SHRINE_POOL).toContain(s.of('item:granted')[1]!.itemId);
		expect(s.river().shrineTaken).toBe(true);
	});

	it('keeps an M2 slice working, adding the river shrine beside it', () => {
		const s = setup();
		s.kingdom.update((k) => {
			k.systems.magic = { offers: { 1: 'lodestone' }, taken: [1] };
		});
		s.bus.emit('kingdom:reset', { kingdomId: 'test' });
		s.start();
		expect(s.offer()).toBe('lodestone');
		expect(s.river()).toMatchObject({ shrineTaken: true, riverShrineTaken: false });
		s.riverShrine();
		expect(RIVER_SHRINE_POOL).toContain(s.of('item:granted').at(-1)!.itemId);
	});

	it('grants the river chests\' items: the kingfisher feather from a chest, the lantern moth from a hidden one', () => {
		const s = setup();
		s.start();
		s.bus.emit('chest:opened', { chestId: 'kingfisher-chest', kind: 'normal', roomId: 'fishers-hut', position: { x: 0, y: 0, z: 0 } });
		s.bus.emit('chest:opened', { chestId: 'moth-chest', kind: 'hidden', roomId: 'otter-holt', position: { x: 0, y: 0, z: 0 } });
		s.bus.emit('chest:opened', { chestId: 'moth-chest', kind: 'hidden', roomId: 'otter-holt', position: { x: 0, y: 0, z: 0 } });
		expect(s.of('item:granted')).toEqual([
			{ itemId: 'kingfisher-feather', source: 'chest', stack: 1 },
			{ itemId: 'lantern-moth', source: 'chest', stack: 1 },
		]);
		expect(s.of('magic:changed').at(-1)!.mods).toMatchObject({ dashCharges: 1, revealRadius: 6 });
	});

	it('names every catalogue item, with a find line and a family-tree line for the river ones', () => {
		setup();
		for (const id of ['kingfisher-feather', 'skipping-stone', 'reed-whistle', 'willow-band', 'ferrymans-coin', 'lantern-moth', 'bridge-iron']) {
			for (const key of [`item.${id}`, `item.${id}.desc`, `item.${id}.tree`]) expect(t(key), key).not.toBe(key);
		}
	});

	it('says what the smash items do in words a first-time player has met (#572)', () => {
		setup();
		expect(t('item.founders-gauntlets.desc')).toBe('Your third swing, and a swing out of a dash, hit harder.');
		expect(t('item.bridge-iron.desc')).toBe('Your third swing hits harder.');
	});

	it('gifts the ferryman\'s coin the first time an heir finds the ferry running', () => {
		const s = setup();
		s.start();
		const enter = (stateId: string) => s.bus.emit('room:entered', { roomId: 'ferry-landing', stateId, fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		enter('base');
		expect(s.of('item:granted')).toEqual([]);
		enter('cleared');
		enter('cleared');
		expect(s.of('item:granted')).toEqual([{ itemId: 'ferrymans-coin', source: 'gift', stack: 1 }]);
		expect(s.kingdom.get().finds.at(-1)).toMatchObject({ itemId: 'ferrymans-coin', roomId: 'ferry-landing', source: 'gift' });
		expect(s.of('magic:changed').at(-1)!.mods.relicBonus).toBe(1.25);
	});

	it('skips an Ember bolt on to a second foe with the skipping stone, never back to the first', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.grant('skipping-stone', 'shrine');
		s.foe('a', 4, 0);
		s.foe('b', 4, 3);
		s.cast();
		s.step(1.5);
		const attacks = s.of('spell:attack');
		expect(attacks).toHaveLength(2);
		expect(new Set(attacks.map((a) => a.id)).size).toBe(1);
		expect(attacks[0]!.origin.x).toBeLessThan(4);
		expect(attacks[1]!.origin.z).toBeGreaterThan(2);
		expect(attacks[1]!.origin.z).toBeLessThan(3);
		expect(s.snapshot().bolts).toEqual([]);
	});

	it('spares what a skipping bolt already struck from its second burst', () => {
		const s = setup();
		s.start();
		s.grant('ember-charm');
		s.grant('skipping-stone', 'shrine');
		s.foe('a', 4, 0);
		s.foe('b', 4, 1.2);
		s.cast();
		s.step(1.5);
		const attacks = s.of('spell:attack');
		expect(attacks).toHaveLength(2);
		expect(attacks[0]!.spare ?? []).toEqual([]);
		expect(attacks[1]!.spare).toEqual(['a']);
		// Both bursts land within a's reach; combat/ resolves a burst against all it overlaps bar its spare list, so a takes one.
		const reachA = attacks.filter((at) => Math.hypot(at.origin.x - 4, at.origin.z) <= at.radius + 0.45);
		expect(reachA).toHaveLength(2);
		expect(reachA.filter((at) => !(at.spare ?? []).includes('a'))).toHaveLength(1);
	});

	it('spends the bolt on its first burst without the stone, or with no foe in reach to skip to', () => {
		const plain = setup();
		plain.start();
		plain.grant('ember-charm');
		plain.foe('a', 4, 0);
		plain.foe('b', 4, 3);
		plain.cast();
		plain.step(1.5);
		expect(plain.of('spell:attack')).toHaveLength(1);

		const alone = setup();
		alone.start();
		alone.grant('ember-charm');
		alone.grant('skipping-stone', 'shrine');
		alone.foe('a', 4, 0);
		alone.foe('far', 4, 9);
		alone.foe('elsewhere', 4, 2, 'chapel');
		alone.cast();
		alone.step(1.5);
		expect(alone.of('spell:attack')).toHaveLength(1);
	});

	it('asks for a quarter heart once the willow band\'s room is clear, once per visit', () => {
		const s = setup();
		s.start();
		s.grant('willow-band', 'shrine');
		const a = s.foe('a', 2, 0);
		const b = s.foe('b', 4, 0);
		const die = (d: Damageable) => {
			d.health = 0;
			s.bus.emit('enemy:died', { id: d.id, kind: 'rusher', roomId: 'village', position: d.position() });
		};
		die(a);
		expect(s.of('heal:request')).toEqual([]);
		die(b);
		expect(s.of('heal:request')).toEqual([{ amount: 0.25, sourceId: 'willow-band' }]);
		die(b);
		expect(s.of('heal:request')).toHaveLength(1);
		s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: 'chapel', doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		die(s.foe('c', 1, 0));
		expect(s.of('heal:request')).toHaveLength(2);
	});

	// guardian/ takes its body off the damageables at the kneel and puts it back, alive, after the grace.
	const guardianFight = (guardianId: string, roomId: string, kind: string) => {
		const s = setup();
		s.entities.currentRoomId = roomId;
		s.start();
		s.grant('willow-band', 'shrine');
		const at = { x: 0, y: 1, z: 0 };
		s.bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: at });
		const body: Damageable = { id: `${roomId}:${guardianId}`, team: 'enemy', kind: 'enemy', subkind: kind, roomId, radius: 1, maxHealth: 20, health: 20, position: () => at };
		let off = s.entities.damageables.add(body);
		const kneel = () => {
			body.health = 1;
			off();
			s.bus.emit('guardian:yielded', { guardianId, roomId, position: at });
			off = s.entities.damageables.add(body);
		};
		const slay = () => {
			body.health = 0;
			off();
			s.bus.emit('guardian:resolved', { guardianId, roomId, outcome: 'slain', generation: 1 });
		};
		const spare = () => {
			s.bus.emit('room:exited', { roomId });
			s.bus.emit('guardian:resolved', { guardianId, roomId, outcome: 'spared', generation: 1 });
		};
		const die = (d: Damageable) => {
			d.health = 0;
			s.bus.emit('enemy:died', { id: d.id, kind: 'rusher', roomId, position: d.position() });
		};
		return { ...s, kneel, slay, spare, die };
	};
	const BAND = { amount: 0.25, sourceId: 'willow-band' };

	it.each([
		['troll', 'ruined-bridge', 'troll'],
		['old-stag', 'guardian-glade', 'stag'],
	])('heals at the %s\'s yield, the same whether the heir then spares or slays it', (guardianId, roomId, kind) => {
		const spared = guardianFight(guardianId, roomId, kind);
		expect(spared.of('heal:request')).toEqual([]);
		spared.kneel();
		expect(spared.of('heal:request')).toEqual([BAND]);
		spared.spare();
		expect(spared.of('heal:request')).toEqual([BAND]);

		const slain = guardianFight(guardianId, roomId, kind);
		slain.kneel();
		expect(slain.of('heal:request')).toEqual([BAND]);
		slain.slay();
		// Whichever way guardian/ reports the kill, the visit has paid.
		slain.bus.emit('enemy:died', { id: `${roomId}:${guardianId}`, kind, roomId, position: { x: 0, y: 1, z: 0 } });
		expect(slain.of('heal:request')).toEqual([BAND]);
	});

	it('waits for the last other foe when a guardian yields with one still up', () => {
		const s = guardianFight('troll', 'ruined-bridge', 'troll');
		const other = s.foe('other', 3, 0, 'ruined-bridge');
		s.kneel();
		expect(s.of('heal:request')).toEqual([]);
		// The kneeling troll is alive, but beaten: it doesn't hold the heal back.
		s.die(other);
		expect(s.of('heal:request')).toEqual([BAND]);
	});

	it('counts a guardian as a foe again on the next visit, and heals nothing at a yield without the band', () => {
		const s = guardianFight('troll', 'ruined-bridge', 'troll');
		s.kneel();
		s.bus.emit('room:entered', { roomId: 'ruined-bridge', stateId: 'base', fromRoomId: 'bridge-foot', doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		s.die(s.foe('late', 2, 0, 'ruined-bridge'));
		expect(s.of('heal:request')).toEqual([BAND]);

		const bare = setup();
		bare.start();
		bare.bus.emit('guardian:yielded', { guardianId: 'troll', roomId: 'village', position: { x: 0, y: 0, z: 0 } });
		expect(bare.of('heal:request')).toEqual([]);
	});

	it('heals nothing on a clear without the willow band, or for a room the heir has left', () => {
		const s = setup();
		s.start();
		const a = s.foe('a', 2, 0);
		a.health = 0;
		s.bus.emit('enemy:died', { id: 'a', kind: 'rusher', roomId: 'village', position: a.position() });
		s.grant('willow-band', 'shrine');
		s.bus.emit('enemy:died', { id: 'gone', kind: 'rusher', roomId: 'chapel', position: a.position() });
		expect(s.of('heal:request')).toEqual([]);
	});
});
