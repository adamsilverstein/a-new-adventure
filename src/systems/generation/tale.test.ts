import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore, newKingdom, type GenerationRecord, type KingdomSave } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { t } from '@core/strings';
import { createGenerationSystem } from '.';
import { HOME_COINS } from './gift';
import { HOME_ID, TELL_ID } from './home';
import { deedsOf, familyTale, planTale } from './tale';

const DT = 1 / 60;
const SEAL = { broken: true, generation: 1, heirName: 'Aldric', outcome: null };

function setup(storage = new MemoryStorage()) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	const entities = new Entities();
	const run = newRunState();
	const time = { elapsed: 0 };
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const pressed = new Set<string>();
	const input = { pressed: (action: string) => pressed.has(action), endStep: () => pressed.clear() };
	const system = createGenerationSystem();
	system.init({ bus, kingdom, entities, run, time, debug: new Debug(), input, options: {}, overlay: null } as unknown as GameContext);
	const step = (seconds = DT) => {
		for (let i = 0; i < Math.ceil(seconds / DT); i++) {
			time.elapsed += DT;
			system.update?.(DT);
			pressed.clear();
		}
	};
	const enter = (roomId: string) => {
		if (entities.currentRoomId) bus.emit('room:exited', { roomId: entities.currentRoomId });
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, fromRoomId: null, stateId: 'base', spawn: { x: 0, y: 0, z: 0 } } as unknown as GameEvents['room:entered']);
	};
	// world/'s part.
	bus.on('home:return', () => enter('village'));
	bus.emit('game:ready', { seed: 5 });
	enter('village');
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const breakSeal = () => {
		enter('river-seal');
		kingdom.update((k) => void (k.seals['river-seal'] = { ...SEAL, generation: k.generation }));
		kingdom.save();
	};
	const shotEnds = () => bus.emit('cinematic:ended', { id: 'seal-break:kneel' });
	const press = () => {
		pressed.add('interact');
		step();
	};
	const door = (id: string) => entities.interactables.get(id);
	const told = () => (kingdom.get().systems.generation as { told?: boolean }).told === true;
	const ended = () => of('cinematic:ended').filter((e) => e.id === 'home-telling').length;
	return { bus, kingdom, entities, run, step, enter, of, breakSeal, shotEnds, press, door, told, ended, storage };
}

describe('telling the family of the river seal (#803)', () => {
	it('follows the seal, heals the heir, and sets them down in the village with the pouch kept', () => {
		const s = setup();
		s.run.pouch = 37;
		s.breakSeal();
		s.shotEnds();
		expect(s.of('home:telling')).toHaveLength(0);
		s.step();
		const [scene] = s.of('home:telling');
		expect(scene).toMatchObject({ family: [], comes: [], at: 0 });
		expect(s.of('heal:request')).toHaveLength(1);
		expect(s.told()).toBe(false);
		s.step(scene!.seconds + 0.1);
		expect(s.ended()).toBe(1);
		expect(s.told()).toBe(true);
		expect(s.entities.currentRoomId).toBe('village');
		expect(s.run.pouch).toBe(37);
		expect(s.kingdom.get().generation).toBe(1);
		expect(s.of('run:ended')).toHaveLength(0);
		expect(s.door(TELL_ID)!.enabled?.()).toBe(false);
	});

	it('jumps to the last picture on one press and ends on the next', () => {
		const s = setup();
		s.breakSeal();
		s.shotEnds();
		s.step();
		s.press();
		expect(s.of('home:telling')).toHaveLength(1);
		s.step(1);
		s.press();
		const [first, jump] = s.of('home:telling');
		expect(jump!.at).toBeGreaterThan(0);
		expect(jump!.at).toBeLessThan(first!.seconds);
		s.press();
		expect(s.ended()).toBe(0);
		s.step(1);
		s.press();
		expect(s.ended()).toBe(1);
		expect(s.told()).toBe(true);
	});

	it('waits at the door after a reload in the middle, before the fire, and tells it once', () => {
		const before = setup();
		before.breakSeal();
		before.shotEnds();
		before.step(3);
		const s = setup(before.storage);
		s.step();
		s.bus.emit('loot:banked', { amount: HOME_COINS, bankTotal: HOME_COINS });
		expect(s.door(TELL_ID)!.enabled?.()).toBe(true);
		expect(s.door(HOME_ID)!.enabled?.()).toBe(false);
		s.door(TELL_ID)!.interact();
		s.step(s.of('home:telling')[0]!.seconds + 0.1);
		s.step(7.5);
		expect(s.of('home:offered')).toHaveLength(0);
		s.step(1);
		expect(s.of('home:offered')).toHaveLength(1);
		expect(s.told()).toBe(true);
		expect(s.door(TELL_ID)!.enabled?.()).toBe(false);
		expect(s.door(HOME_ID)!.enabled?.()).toBe(true);
		expect(setup(s.storage).door(TELL_ID)!.enabled?.()).toBe(false);
	});

	it.each([['before the scene', false], ['during it', true]])('leaves it to the next heir when this one falls %s', (_, during) => {
		const s = setup();
		s.breakSeal();
		if (during) {
			s.shotEnds();
			s.step(2);
		}
		s.bus.emit('player:died', { roomId: 'river-seal', sourceId: 'wound' } as unknown as GameEvents['player:died']);
		s.shotEnds();
		s.step(6);
		expect(s.of('home:telling')).toHaveLength(during ? 1 : 0);
		expect(s.told()).toBe(false);
		s.bus.emit('run:continue', { generation: 2 });
		s.enter('village');
		s.door(TELL_ID)!.interact();
		expect(s.of('home:telling').at(-1)!.family).toHaveLength(1);
	});

	it('does not follow another seal', () => {
		const s = setup();
		s.kingdom.update((k) => void (k.seals['seal-stone'] = { ...SEAL }));
		s.shotEnds();
		s.step(1);
		expect(s.of('home:telling')).toHaveLength(0);
	});
});

/** A family of `n`, each fallen at the weir unless `lives` says more. */
function family(n: number, lives: Record<number, Partial<GenerationRecord>> = {}): KingdomSave {
	const save = newKingdom('tale', 5);
	const name = (g: number) => `Heir${g}`;
	save.generation = n;
	save.heir = { name: name(n), generation: n };
	for (let g = 1; g < n; g++) save.history.push({ generation: g, heirName: name(g), cause: 'died', roomId: 'weir', coinsBanked: 0, coinsLost: 0, ...lives[g] });
	save.seals['river-seal'] = { ...SEAL, generation: n, heirName: name(n) };
	return save;
}

describe('the tale', () => {
	setup();
	const said = (save: KingdomSave) => familyTale(save).map((d) => t(d.key, d.vars));

	it('gives each heir their best deed, and the next best after the same kind', () => {
		const save = family(4, { 1: { coinsBanked: 40 }, 2: { coinsBanked: 60 }, 3: { cause: 'banked', roomId: null, gift: { tier: 1, to: 'Heir4' } } });
		expect(said(save)).toEqual(['Heir1 brought home 40 coins.', 'Heir2 got as far as the weir.', 'Heir3 grew old here, and made a shield for Heir4.', 'Heir4 broke the river seal.']);
	});

	it('names the second of two with nothing to tell', () => {
		const nothing = { cause: 'quit', roomId: null } as const;
		expect(said(family(4, { 1: nothing, 2: nothing, 3: nothing }))).toEqual(['Heir1 set out.', 'Heir2.', 'Heir3.', 'Heir4 broke the river seal.']);
	});

	it('does not count the sword from the family chest as a find', () => {
		const save = family(2);
		save.finds.push({ itemId: 'ember-charm', generation: 1, heirName: 'Heir1', roomId: 'village', source: 'inherited-chest' });
		expect(deedsOf(save, 1).map((d) => d.kind)).toEqual(['fell']);
	});

	it.each([1, 2, 8, 10, 11, 20, 21, 30, 31, 100])('names all of a family of %i in order, in 45 s', (n) => {
		const plan = planTale(familyTale(family(n)));
		const names = plan.pages.slice(1).flatMap((p) => [...p.text.matchAll(/Heir(\d+)/g)].map((m) => Number(m[1])));
		expect(names).toEqual(Array.from({ length: n }, (_, i) => i + 1));
		expect(plan.comes).toHaveLength(n - 1);
		expect(plan.comes).toEqual([...plan.comes].sort((a, b) => a - b));
		expect(plan.seconds).toBeLessThanOrEqual(45.001);
		expect(plan.pages.at(-1)!.text).toContain(`${{ 1: 'One heir', 2: 'Two heirs', 8: 'Eight heirs', 10: 'Ten heirs', 11: 'Eleven heirs' }[n] ?? `${n} heirs`}, one fire.`);
	});

	it('never calls the village square a room somebody saw first', () => {
		const save = family(2);
		for (const id of ['village', 'weir']) save.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, firstVisitedIn: 1, cleared: [], scuffs: [] };
		expect(said(save)[0]).toBe('Heir1 was the first to see the weir.');
		delete save.rooms.weir;
		expect(said(save)[0]).toBe('Heir1 got as far as the weir.');
	});

	it('has words for every deed', () => {
		const save = family(3);
		for (const id of ['troll', 'old-stag']) {
			for (const outcome of ['spared', 'slain', 'paid', 'passed'] as const) {
				save.guardians[id] = { met: [1], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: outcome, disposition: 'wary', deeds: [{ generation: 1, heirName: 'Heir1', outcome }] };
				for (const d of deedsOf(save, 1)) expect(t(d.key, d.vars)).toMatch(/^Heir1 [^{}]*\.$/);
			}
		}
	});
});
