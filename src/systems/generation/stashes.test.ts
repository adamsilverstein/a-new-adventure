import { describe, expect, it } from 'vitest';
import { type PointLight, Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Entities } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { MemoryStorage } from '@core/storage';
import type { RoomDef } from '../world/rooms';
import { OPEN_TIMING } from './stash';
import { registerStrings } from '@core/strings';
import { STASH_STRINGS, createStashes } from './stashes';

registerStrings(STASH_STRINGS);

const shrine: RoomDef = {
	id: 'old-shrine',
	name: 'room.old-shrine',
	area: 'forest',
	size: { width: 18, depth: 16 },
	spawn: { x: 0, z: 6.5 },
	doors: [],
	states: { base: { label: 'base', blocks: [], props: [{ id: 'stash-chest', kind: 'stash-chest', x: 0, z: -2.2 }], spawns: [] } },
};

function setup(storage = new MemoryStorage(), generation = 1) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(storage, bus, 'test', 5);
	kingdom.update((s) => {
		s.generation = generation;
		s.heir = { name: `Heir ${generation}`, generation };
	});
	const entities = new Entities();
	const time = { elapsed: 0 };
	const player = { position: new Vector3(0, 0, 6), facing: new Vector3(0, 0, 1), controllable: true, teleport: (p: { x: number; z: number }) => player.position.set(p.x, 0, p.z) };
	entities.player = player as never;
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const pending: string[] = [];
	const scene = new Scene();
	const ctx = { bus, kingdom, entities, time, scene } as unknown as GameContext;
	const stashes = createStashes(ctx, () => pending, { 'old-shrine': shrine });
	const of = <K extends keyof GameEvents>(type: K) => log.filter((e) => e.type === type).map((e) => e.payload as GameEvents[K]);
	const step = (seconds: number) => {
		for (let i = 0; i < Math.ceil(seconds * 60); i++) {
			time.elapsed += 1 / 60;
			stashes.update(true);
		}
	};
	const chest = () => entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest')!;
	stashes.enter('old-shrine', 'base');
	const glow = () => (scene.getObjectByName('stash:light') as PointLight).intensity;
	return { bus, kingdom, player, stashes, of, step, chest, pending, storage, glow };
}

describe('the grandfather\'s chest', () => {
	it('the first heir to reach it kneels and leaves the blade for their grandchild', () => {
		const s = setup();
		s.step(0.5);
		expect(s.kingdom.get().stashes).toEqual([]);
		s.player.position.set(0.5, 0, -0.5);
		s.step(1 / 60);
		expect(s.kingdom.get().stashes).toHaveLength(1);
		expect(s.kingdom.get().stashes[0]).toMatchObject({ opensFrom: 3, opened: false, hiddenBy: { name: 'Heir 1', generation: 1 } });
		expect(s.of('cinematic:request')[0]!.id).toMatch(/:kneel$/);
		expect(s.of('bark:show')[0]!.speaker).toBe('Heir 1');
		// Only once: walking back past it later hides nothing more.
		s.step(5);
		expect(s.of('cinematic:request')).toHaveLength(1);
	});

	it('stays shut for the child, with a "not yet"', () => {
		const first = setup();
		first.player.position.set(0, 0, -1);
		first.step(3);
		const s = setup(first.storage, 2);
		expect(s.chest().prompt).toBe('prompt.stash.locked');
		s.chest().interact();
		expect(s.of('chest:opened')).toEqual([]);
		expect(s.of('bark:show')[0]!.text).toContain('Heir 1');
		expect(s.kingdom.get().stashes[0]!.opened).toBe(false);
	});

	it('opens for the grandchild: chest first, then the blade and the chime at the flare', () => {
		const first = setup();
		first.player.position.set(0, 0, -1);
		first.step(3);
		const s = setup(first.storage, 3);
		expect(s.chest().prompt).toBe('prompt.open');
		s.chest().interact();
		expect(s.of('cinematic:request')).toMatchObject([{ id: 'stash-open:kneel', pushMs: OPEN_TIMING.pushMs, holdMs: OPEN_TIMING.holdMs }]);
		expect(s.kingdom.get().stashes[0]!.opened).toBe(true);
		expect(s.chest().enabled()).toBe(false);

		s.step(OPEN_TIMING.glow / 1000 - 0.1);
		expect(s.of('item:granted')).toEqual([]);
		// Nothing that chimes until the flare, so audio/ chimes once.
		expect(s.of('chest:opened')).toEqual([]);
		s.step(0.2);
		expect(s.of('item:granted')).toEqual([{ itemId: 'ancestor-blade', source: 'stash' }]);
		expect(s.of('chest:opened')).toEqual([{ chestId: 'stash-chest', kind: 'stash', roomId: 'old-shrine', position: { x: 0, y: 0, z: -2.2 } }]);
		expect(s.of('stash:opened')[0]).toMatchObject({ stashId: 'old-shrine:stash-chest', itemId: 'ancestor-blade', hiddenBy: { name: 'Heir 1', generation: 1 } });
		expect(s.pending).toEqual([]);
		s.step(3);
		s.chest().interact();
		expect(s.of('item:granted')).toHaveLength(1);
	});

	it('a reload between the press and the flare still hands over the blade, once', () => {
		const first = setup();
		first.player.position.set(0, 0, -1);
		first.step(3);
		const s = setup(first.storage, 3);
		s.chest().interact();
		s.step(1);
		expect(s.pending).toEqual(['old-shrine:stash-chest']);
		s.stashes.resume();
		expect(s.of('item:granted')).toEqual([{ itemId: 'ancestor-blade', source: 'stash' }]);
		expect(s.pending).toEqual([]);
		s.stashes.resume();
		expect(s.of('item:granted')).toHaveLength(1);
	});

	it('a skipped opening still hands over the blade, once', () => {
		const first = setup();
		first.player.position.set(0, 0, -1);
		first.step(3);
		const s = setup(first.storage, 3);
		s.chest().interact();
		expect(s.of('cinematic:request')[0]!.skipAfterMs).toBe(OPEN_TIMING.skipAfterMs);
		s.step(2.2);
		s.bus.emit('cinematic:ended', { id: 'stash-open:kneel' });
		expect(s.of('item:granted')).toEqual([{ itemId: 'ancestor-blade', source: 'stash' }]);
		expect(s.of('stash:opened')).toHaveLength(1);
		s.step(4);
		expect(s.of('item:granted')).toHaveLength(1);
		expect(s.chest().enabled()).toBe(false);
	});

	it('leaving mid-opening hands the blade over at once', () => {
		const first = setup();
		first.player.position.set(0, 0, -1);
		first.step(3);
		const s = setup(first.storage, 3);
		s.chest().interact();
		s.step(1);
		s.stashes.leave();
		expect(s.of('item:granted')).toEqual([{ itemId: 'ancestor-blade', source: 'stash' }]);
		expect(s.pending).toEqual([]);
	});

	describe('its light, which stays in the scene for every room', () => {
		/** The grandchild at the chest, partway through the opening with the light up. */
		const midOpening = () => {
			const first = setup();
			first.player.position.set(0, 0, -1);
			first.step(3);
			const s = setup(first.storage, 3);
			s.stashes.frame(1 / 60);
			expect(s.glow()).toBeGreaterThan(0.5);
			s.chest().interact();
			s.step(2.2);
			expect(s.glow()).toBeGreaterThan(0.1);
			return s;
		};
		const goesDark = (s: ReturnType<typeof setup>) => {
			expect(s.glow()).toBe(0);
			s.step(1);
			s.stashes.frame(1 / 60);
			expect(s.glow()).toBe(0);
		};

		it('goes dark when the heir leaves a chest that is ready', () => {
			const first = setup();
			first.player.position.set(0, 0, -1);
			first.step(3);
			const s = setup(first.storage, 3);
			s.stashes.frame(1 / 60);
			expect(s.glow()).toBeGreaterThan(0.5);
			s.stashes.enter('elsewhere', 'base');
			goesDark(s);
		});

		it('goes dark when the heir leaves mid-opening', () => {
			const s = midOpening();
			s.stashes.leave();
			goesDark(s);
		});

		it('goes dark when the opening is skipped, and when it plays out', () => {
			const skipped = midOpening();
			skipped.bus.emit('cinematic:ended', { id: 'stash-open:kneel' });
			goesDark(skipped);
			const whole = midOpening();
			whole.step(OPEN_TIMING.end / 1000);
			goesDark(whole);
		});

		it('is dark after a reload mid-opening', () => {
			const reloaded = setup(midOpening().storage, 3);
			reloaded.stashes.resume();
			goesDark(reloaded);
		});
	});
});
