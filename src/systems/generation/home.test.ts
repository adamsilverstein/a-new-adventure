import { describe, expect, it } from 'vitest';
import { atAge, lookFor } from '@art/index';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { createGenerationSystem, HANDOFF_DELAY_S } from '.';
import { HOME_COINS } from './gift';
import { FIRE_S, HOME_ID, QUIET_S } from './home';
import { PEACEFUL_CHANGES } from './rules';

const DT = 1 / 60;

function setup(storage = new MemoryStorage(), title = false) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	const entities = new Entities();
	const run = newRunState();
	const time = { elapsed: 0 };
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	bus.on('run:started', ({ runId }) => Object.assign(run, newRunState(run.runsThisSession + 1), { runId }));
	// loot/'s part: the pouch goes in the bank.
	const bank = () => {
		const amount = run.pouch;
		if (!amount) return;
		run.pouch = 0;
		kingdom.update((k) => void (k.bank += amount));
		kingdom.save();
		bus.emit('loot:banked', { amount, bankTotal: kingdom.get().bank });
	};
	bus.on('bank:request', bank);
	const pressed = new Set<string>();
	const input = { pressed: (action: string) => pressed.delete(action) };
	const debug = new Debug();
	const system = createGenerationSystem();
	system.init({ bus, kingdom, entities, run, time, debug, input, options: { title }, overlay: null } as unknown as GameContext);
	const step = (seconds = DT) => {
		for (let i = 0; i < Math.ceil(seconds / DT); i++) {
			time.elapsed += DT;
			system.update?.(DT);
		}
	};
	const enter = (roomId: string) => {
		if (entities.currentRoomId) bus.emit('room:exited', { roomId: entities.currentRoomId });
		entities.currentRoomId = roomId;
		bus.emit('room:entered', { roomId, fromRoomId: null, stateId: 'base', spawn: { x: 0, y: 0, z: 0 } } as unknown as GameEvents['room:entered']);
	};
	const start = () => {
		bus.emit('game:ready', { seed: 5 });
		enter('village');
	};
	const door = () => entities.interactables.get(HOME_ID);
	const earn = (coins = HOME_COINS) => {
		run.pouch = coins;
		bank();
	};
	const page: { __game?: { do(action: string, ...args: unknown[]): unknown } } = {};
	debug.install(page, {});
	const answer = (stay: boolean) => page.__game!.do('homeAnswer', stay);
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const saved = () => JSON.parse(storage.getItem('ana:kingdom:test')!) as ReturnType<typeof kingdom.get>;
	return { bus, kingdom, entities, run, step, enter, start, door, earn, answer, of, saved, storage, pressed, types: () => log.map((e) => e.type) };
}

/** An heir home with `coins`, asked at the door. */
function asked(coins = HOME_COINS, storage?: MemoryStorage) {
	const s = setup(storage);
	s.start();
	s.earn(coins);
	s.door()!.interact();
	return s;
}

describe('the offer', () => {
	it('is not there for an heir with nothing to stop for', () => {
		const s = setup();
		s.start();
		s.earn(HOME_COINS - 1);
		s.step(5);
		expect(s.door()!.enabled()).toBe(false);
		expect(s.of('home:offered')).toEqual([]);
	});

	it('comes once enough is brought home, is said once, and stays quiet after a reload', () => {
		const s = setup();
		s.start();
		s.earn();
		expect(s.door()!.enabled()).toBe(true);
		s.step(5);
		expect(s.of('home:offered')).toEqual([{ generation: 1 }]);
		expect(s.of('bark:show')).toHaveLength(1);
		s.enter('pot-corridor');
		expect(s.door()).toBeUndefined();
		s.enter('village');
		s.step(5);
		s.kingdom.save();
		const again = setup(s.storage);
		again.start();
		again.step(5);
		expect(again.door()!.enabled()).toBe(true);
		expect([...s.of('home:offered'), ...again.of('home:offered')]).toHaveLength(1);
	});

	it('waits for a quiet spell after any other line, with the door open meanwhile', () => {
		const s = setup();
		s.start();
		s.earn();
		s.bus.emit('bark:show', { id: 'place.waystone', text: 'The waystone is lit.', speaker: null, position: null, durationMs: 6000, channel: 'bark' });
		s.step(6 + QUIET_S - 0.5);
		expect(s.door()!.enabled()).toBe(true);
		expect(s.of('home:offered')).toEqual([]);
		s.step(1);
		expect(s.of('home:offered')).toHaveLength(1);
	});

	it('is saved the moment it is made, so a crash or a killed tab never repeats it', () => {
		const s = setup();
		s.start();
		s.earn();
		// Any system's save, before the line is spoken.
		s.kingdom.save();
		s.step(5);
		expect(s.of('home:offered')).toHaveLength(1);
		const again = setup(s.storage);
		again.start();
		expect(again.door()!.enabled()).toBe(true);
		again.step(20);
		expect(again.of('home:offered')).toEqual([]);
	});

	it('comes when this heir breaks a seal, but not for a seal an ancestor broke', () => {
		const s = setup();
		s.start();
		s.kingdom.update((k) => void (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Aldric', outcome: null }));
		expect(s.door()!.enabled()).toBe(true);
		s.kingdom.update((k) => void (k.seals['seal-stone']!.generation = 0));
		expect(s.door()!.enabled()).toBe(false);
	});
});

describe('the question', () => {
	it('asks first, holding the heir, and changes nothing until answered', () => {
		const s = asked();
		expect(s.of('home:asked')).toEqual([{ generation: 1, coins: HOME_COINS }]);
		expect(s.of('cinematic:started')).toEqual([{ id: 'home-ask' }]);
		s.step(30);
		expect(s.kingdom.get().history).toEqual([]);
		expect(s.door()!.enabled()).toBe(false);
	});

	it('lets the heir go back out, and asks again only when they come to the door again', () => {
		const s = asked();
		s.answer(false);
		s.step(1);
		expect(s.of('home:answered')).toEqual([{ generation: 1, stay: false }]);
		expect(s.of('cinematic:ended')).toEqual([{ id: 'home-ask' }]);
		expect(s.kingdom.get()).toMatchObject({ generation: 1, history: [] });
		expect(s.door()!.enabled()).toBe(true);
		expect(s.of('home:asked')).toHaveLength(1);
	});

	it('is forgotten by a reload: same heir, same coins, nothing lost', () => {
		const s = asked();
		s.kingdom.save();
		const again = setup(s.storage);
		again.start();
		expect(again.kingdom.get()).toMatchObject({ generation: 1, history: [], bank: HOME_COINS });
		expect(again.of('home:asked')).toEqual([]);
		expect(again.door()!.enabled()).toBe(true);
	});

	it('goes when the heir falls while it is up', () => {
		const s = asked();
		s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'village', sourceId: 'x' });
		s.answer(true);
		s.step(HANDOFF_DELAY_S + 0.1);
		expect(s.kingdom.get().history.map((h) => h.cause)).toEqual(['died']);
		expect(s.of('home:fire')).toEqual([]);
		expect(s.of('cinematic:ended')).toEqual([{ id: 'home-ask' }]);
	});
});

describe('staying', () => {
	it('banks the pouch, shows the fire, and hands on with the gift', () => {
		const s = asked(300);
		s.run.pouch = 100;
		s.answer(true);
		const [fire] = s.of('home:fire');
		const seed = s.kingdom.get().seed;
		expect(fire).toMatchObject({ tier: 3, seconds: FIRE_S, giver: atAge(lookFor(seed, 1, 'young'), 'old'), heir: lookFor(seed, 2, 'young') });
		expect(s.run.pouch).toBe(0);
		s.step(FIRE_S - 0.5);
		expect(s.of('run:ended')).toEqual([]);
		s.step(1);
		const save = s.kingdom.get();
		expect(s.of('run:ended')).toMatchObject([{ cause: 'banked' }]);
		expect(save).toMatchObject({ generation: 2, bank: 400, relics: [], gift: { kind: 'shield', tier: 3, left: 3, from: 'Aldric' } });
		expect(save.history).toMatchObject([{ generation: 1, heirName: 'Aldric', cause: 'banked', roomId: null, coinsBanked: 400, coinsLost: 0, look: { age: 'old' }, gift: { tier: 3, to: save.heir.name } }]);
		expect(save.heir.look?.age).toBe('young');
		expect(save.inheritedChest.note?.text).toContain('by the fire');
		expect(save.inheritedChest.note?.text).not.toContain('I fell');
		// The order the card, chronicle and telemetry rely on.
		const order = s.types().filter((x) => ['home:answered', 'home:fire', 'cinematic:ended', 'run:ended', 'generation:started'].includes(x)).slice(1);
		expect(order).toEqual(['home:answered', 'cinematic:ended', 'home:fire', 'cinematic:ended', 'run:ended', 'generation:started']);
	});

	it('can be skipped, but not by the press that chose it', () => {
		const s = asked();
		s.answer(true);
		s.pressed.add('attack');
		s.step(0.1);
		expect(s.of('run:ended')).toEqual([]);
		s.step(1);
		s.pressed.add('attack');
		s.step(0.1);
		expect(s.of('run:ended')).toHaveLength(1);
		expect(s.kingdom.get().generation).toBe(2);
	});

	it('hands the gift on after a reload mid-scene, once', () => {
		const s = asked(300);
		s.answer(true);
		s.step(2);
		const again = setup(s.storage);
		again.start();
		expect(again.of('run:ended')).toMatchObject([{ cause: 'banked' }]);
		expect(again.kingdom.get()).toMatchObject({ generation: 2, gift: { tier: 2, left: 2 } });
		expect(again.kingdom.get().heir.look?.age).toBe('young');
		expect(again.of('home:fire')).toEqual([]);
		const third = setup(s.storage);
		third.start();
		expect(third.kingdom.get()).toMatchObject({ generation: 2, gift: { left: 2 } });
		expect(third.kingdom.get().history).toHaveLength(1);
	});

	it('hands the gift on behind the title after a reload mid-scene, and tells it when play starts', () => {
		const s = asked(300);
		s.answer(true);
		s.step(2);
		const again = setup(s.storage, true);
		again.start();
		expect(again.of('run:ended')).toMatchObject([{ cause: 'banked' }]);
		expect(again.kingdom.get()).toMatchObject({ generation: 2, gift: { tier: 2, left: 2 } });
		expect(again.of('room:changed')).toEqual([]);
		again.bus.emit('title:closed', {});
		expect(again.of('generation:started')).toHaveLength(1);
		expect(again.of('room:changed')).toHaveLength(PEACEFUL_CHANGES);
		expect(again.kingdom.get().gift).toMatchObject({ left: 2 });
	});

	it('changes fewer rooms than a fall', () => {
		const s = asked();
		for (const roomId of ['pot-corridor', 'well-yard', 'market-street']) for (let i = 0; i < 9; i++) s.bus.emit('breakable:smashed', { id: `${roomId}:p${i}`, kind: 'pot', roomId, position: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.answer(true);
		s.step(FIRE_S + 0.1);
		expect(s.of('room:changed').length).toBeLessThanOrEqual(PEACEFUL_CHANGES);
		expect(s.of('room:changed').length).toBeGreaterThan(0);
	});
});

describe('the gift', () => {
	it('lasts one life: a fall leaves the next heir none, used or not', () => {
		const s = asked();
		s.answer(true);
		s.step(FIRE_S + 0.1);
		s.bus.emit('run:continue', { generation: 2 });
		expect(s.kingdom.get().gift).toMatchObject({ left: 1 });
		s.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'village', sourceId: 'x' });
		s.step(HANDOFF_DELAY_S + 0.1);
		expect(s.kingdom.get().gift ?? null).toBeNull();
		expect(s.saved().gift ?? null).toBeNull();
	});

	it('does not add up: the next heir who stays gives only their own', () => {
		const s = asked(400);
		s.answer(true);
		s.step(FIRE_S + 0.1);
		s.bus.emit('run:continue', { generation: 2 });
		// The coins of the first life count for nothing now.
		expect(s.door()!.enabled()).toBe(false);
		s.earn();
		s.door()!.interact();
		s.answer(true);
		s.step(FIRE_S + 0.1);
		expect(s.kingdom.get()).toMatchObject({ generation: 3, gift: { tier: 1, left: 1 } });
	});

	it('drops one that makes no sense from a hand-edited save', () => {
		const s = setup();
		s.start();
		s.kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 3, left: 99, from: 'X' }));
		s.kingdom.save();
		const again = setup(s.storage);
		again.start();
		expect(again.kingdom.get().gift).toMatchObject({ left: 3 });
	});
});
