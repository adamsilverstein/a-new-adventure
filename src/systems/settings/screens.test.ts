import { newKingdom } from '@core/kingdom';
import { describe, expect, it } from 'vitest';
import { ROOMS, type RoomDef } from '../world/rooms';
import { registerStrings } from '@core/strings';
import { familyTree } from './family';
import { coinLines } from './screens';
import { registerSettingsStrings } from './strings';
import { threeGenerations } from './fixtures';
import { layoutRooms, mapRooms } from './mapgrid';

describe('familyTree', () => {
	it('lists three heirs, oldest first, with how each fell and what they changed and found', () => {
		const tree = familyTree(threeGenerations());
		expect(tree.map((h) => [h.generation, h.name, h.fate, h.roomId])).toEqual([
			[1, 'Aldric', 'died', 'pot-corridor'],
			[2, 'Bren', 'died', 'well-yard'],
			[3, 'Cael', 'living', null],
		]);
		expect(tree[0].changes.map((c) => [c.roomId, c.to, c.reason])).toEqual([
			['pot-corridor', 'collapsed', 'died'],
			['market-street', 'opened-wall', 'smashed'],
		]);
		expect(tree[0]).toMatchObject({ finds: ['founders-gauntlets'], stashed: 'ancestor-blade', guardian: null, coinsBanked: 40 });
		expect(tree[1]).toMatchObject({ finds: ['ember-charm'], guardian: 'spared', sealBroken: true, coinsLost: 18 });
		expect(tree.map((h) => h.sealBroken)).toEqual([false, true, false]);
		expect(tree[1].look).toMatchObject({ seed: 202, age: 'old' });
		expect(tree[2]).toMatchObject({ changes: [], finds: [], look: { seed: 303 } });
	});

	it('credits the slay to the heir who slew the troll, not to a later heir who broke its seal (#278)', () => {
		const save = threeGenerations();
		// Aldric slew the troll and died before the seal; Cael, who never met it, broke the seal (guardian/ records 'passed').
		save.guardians.troll = { met: [1], fought: 1, spared: 0, slain: 1, paid: 0, gifted: false, lastOutcome: 'slain', disposition: 'hostile' };
		save.seals['river-seal'] = { broken: true, generation: 3, heirName: 'Cael', outcome: 'passed' };
		const tree = familyTree(save);
		expect(tree[0]).toMatchObject({ name: 'Aldric', guardian: 'slain' });
		expect(tree[2]).toMatchObject({ name: 'Cael', guardian: 'passed', sealBroken: true });
	});

	it("lists each heir's relics still waiting and the coins a later heir picked up (#212)", () => {
		const save = threeGenerations();
		save.relics.push({ id: 'relic-1', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, coins: 2, generation: 1, heirName: 'Aldric' });
		// Aldric's record says nothing was lost (loose coins at death in an older save), but the relic is there.
		let tree = familyTree(save);
		expect(tree[0]).toMatchObject({ waiting: [{ roomId: 'pot-corridor', coins: 2 }], recovered: [] });
		expect(tree[1]).toMatchObject({ waiting: [{ roomId: 'well-yard', coins: 18 }], recovered: [] });
		// Cael picks up Bren's pouch.
		save.relics = save.relics.filter((r) => r.id !== 'relic-2');
		save.history[1]!.recovered = [{ coins: 18, by: 'Cael' }];
		tree = familyTree(save);
		expect(tree[1]).toMatchObject({ waiting: [], recovered: [{ coins: 18, by: 'Cael' }] });
	});

	it('says how many coins were dropped even when some were picked up, so a relic lost to the cap still counts (#235)', () => {
		registerSettingsStrings();
		registerStrings({ 'room.well-yard': 'Well yard' });
		const heir = { ...familyTree(threeGenerations())[1]!, coinsBanked: 0, coinsLost: 30, waiting: [{ roomId: 'well-yard', coins: 10 }], recovered: [{ coins: 12, by: 'Cael' }] };
		expect(coinLines(heir, ROOMS)).toEqual(['30 coins dropped where they fell', '10 coins still lie in the well yard', '12 coins picked up by Cael']);
		expect(coinLines({ ...heir, coinsLost: 0, waiting: [], recovered: [] }, ROOMS)).toEqual([]);
		// All of them still in one place: one line says both.
		expect(coinLines({ ...heir, coinsBanked: 5, coinsLost: 10, waiting: [{ roomId: 'well-yard', coins: 10 }], recovered: [] }, ROOMS)).toEqual(['5 coins banked', '10 coins still lie in the well yard']);
	});

	it('reads an M1 save, which has no changes or finds in its history', () => {
		const save = threeGenerations();
		save.history = save.history.map(({ look: _l, changes: _c, finds: _f, ...rest }) => rest);
		save.heir = { name: 'Cael', generation: 3 };
		const tree = familyTree(save);
		// Rooms remember the generation they changed in: heir N changed what moved in N + 1.
		expect(tree[0].changes.map((c) => [c.roomId, c.to])).toEqual([
			['pot-corridor', 'collapsed'],
			['market-street', 'opened-wall'],
		]);
		expect(tree[1].changes.map((c) => c.roomId)).toEqual(['well-yard']);
		expect(tree[1].finds).toEqual(['ember-charm']);
		expect(tree.every((h) => h.look === null)).toBe(true);
	});

	it('has just the first heir in a new kingdom, and no living heir between a death and the handoff', () => {
		const save = newKingdom('k', 1);
		expect(familyTree(save).map((h) => [h.name, h.fate])).toEqual([['Aldric', 'living']]);
		save.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'village', coinsBanked: 0, coinsLost: 3 });
		expect(familyTree(save).map((h) => [h.name, h.fate])).toEqual([['Aldric', 'died']]);
	});
});

describe('layoutRooms', () => {
	it('keeps authored cells and places every other room once, on its own cell', () => {
		const layout = layoutRooms(ROOMS);
		expect(layout.size).toBe(Object.keys(ROOMS).length);
		for (const [id, def] of Object.entries(ROOMS)) if (def.map) expect(layout.get(id)).toEqual(def.map);
		const cells = [...layout.values()].map((c) => `${c.x},${c.y}`);
		expect(new Set(cells).size).toBe(cells.length);
	});

	it('steps through a door wall from a placed neighbour', () => {
		const base = { label: '', blocks: [], props: [], spawns: [] };
		const room = (id: string, doors: RoomDef['doors'], map?: { x: number; y: number }): RoomDef => ({
			id,
			name: id,
			area: 'village',
			size: { width: 10, depth: 10 },
			spawn: { x: 0, z: 0 },
			doors,
			states: { base },
			map,
		});
		const rooms = {
			a: room('a', [{ id: 'e', side: 'east', offset: 0, to: 'b', toDoor: 'w' }], { x: 0, y: 0 }),
			b: room('b', [{ id: 's', side: 'south', offset: 0, to: 'c', toDoor: 'n' }]),
			c: room('c', []),
		};
		const layout = layoutRooms(rooms);
		expect(layout.get('b')).toEqual({ x: 1, y: 0 });
		expect(layout.get('c')).toEqual({ x: 1, y: 1 });
	});
});

describe('mapRooms', () => {
	it('shows visited rooms only, with changed states, relics and the waiting stash', () => {
		const save = threeGenerations();
		const map = mapRooms(save, ROOMS, 'forest-edge');
		const ids = map.map((r) => r.roomId);
		expect(ids).toContain('pot-corridor');
		expect(ids).not.toContain('chapel');
		expect(ids).not.toContain('seal-stone');
		const corridor = map.find((r) => r.roomId === 'pot-corridor')!;
		expect(corridor).toMatchObject({ stateId: 'collapsed', tell: { kind: 'collapsed-floor' }, stateLabel: 'Floor collapsed across the middle', changedInGeneration: 2 });
		expect(map.find((r) => r.roomId === 'well-yard')).toMatchObject({ tell: { kind: 'flooded' }, relics: [{ coins: 18, heirName: 'Bren' }] });
		expect(map.find((r) => r.roomId === 'old-shrine')).toMatchObject({ stash: true, tell: null });
		expect(map.find((r) => r.roomId === 'forest-edge')).toMatchObject({ current: true });
		expect(map.find((r) => r.roomId === 'village')!.links.length).toBeGreaterThan(0);
	});

	it('shows the current room even before it has been saved as visited', () => {
		const map = mapRooms(newKingdom('k', 1), ROOMS, 'village');
		expect(map.map((r) => r.roomId)).toEqual(['village']);
		expect(map[0].links).toEqual([]);
	});
});
