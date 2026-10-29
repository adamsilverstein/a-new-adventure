import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import { registerStrings } from '@core/strings';
import { createStorySystem, type StorySlice } from '.';
import { threeGenerations } from './fixtures/three-generations';
import type { Storylet } from './storylets';

registerStrings({ 'room.forest-edge': 'Forest edge', 'room.pot-corridor': 'Pot corridor' });

function setup(storage = new MemoryStorage(), storylets?: Storylet[]) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 11);
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const ctx = { bus, kingdom, run: newRunState(), debug: new Debug() } as unknown as GameContext;
	createStorySystem(storylets).init(ctx);
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const started = () => bus.emit('generation:started', { generation: kingdom.get().generation, heirName: kingdom.get().heir.name, changedRooms: [] });
	return { bus, kingdom, of, started, storage };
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

	it('tells where the last heir fell on the next generation card', () => {
		const s = setup(fixtureStorage());
		s.started();
		const [line] = s.of('bark:show');
		expect(line?.channel).toBe('chronicle');
		expect(line?.text).toContain('forest edge');
		expect(line?.text).not.toMatch(/\{\w+\}/);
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
