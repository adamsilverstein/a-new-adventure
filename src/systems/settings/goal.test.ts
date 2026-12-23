import { newKingdom, type KingdomSave } from '@core/kingdom';
import { registerStrings } from '@core/strings';
import { describe, expect, it } from 'vitest';
import { ROOMS, START_ROOM, type RoomDef } from '../world/rooms';
import { GOAL_FROM_ROOM, goalShown, nearestWay, nextGoal, nextSeal, openWays, pointerGoal, pointerTo, pointTo, sealOrder, seenAll, wayToward, knownRooms } from './goal';
import { layoutRooms, mapRooms } from './mapgrid';
import { minimapCells, missedGoal } from './minimap';
import { describeRoom, goalLine } from './screens';
import { registerSettingsStrings } from './strings';

/** A kingdom with `visited` rooms seen and `broken` seals broken. */
function kingdom(visited: string[], broken: string[] = [], states: Record<string, string> = {}): KingdomSave {
	const save = newKingdom('goal-test', 1);
	for (const id of visited) save.rooms[id] = { stateId: states[id] ?? 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
	for (const [id, stateId] of Object.entries(states)) save.rooms[id] ??= { stateId, changedInGeneration: 0, visited: false, cleared: [], scuffs: [] };
	for (const id of broken) save.seals[id] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'spared' };
	return save;
}

const known = (save: KingdomSave, current: string) => knownRooms(save, ROOMS, current);

/** The forest's east branch, from the village to the mushroom ring. */
const EAST_BRANCH = ['village', 'market-street', 'back-alley', 'forest-edge', 'bramble-path', 'ember-hollow', 'mossy-bridge', 'woodcutter-camp', 'fallen-oak', 'swarm-hive', 'mushroom-ring'];
const FOREST = [...EAST_BRANCH, 'hunter-blind', 'sunken-path', 'old-shrine', 'thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'];

/** A room with no more than the fields the goal reads. */
function tiny(id: string, doors: RoomDef['doors'], seal?: string): RoomDef {
	return {
		id,
		name: `room.${id}`,
		area: 'village',
		size: { width: 10, depth: 10 },
		spawn: { x: 0, z: 0 },
		doors,
		states: { base: { label: '', blocks: [], props: seal ? [{ id: seal, kind: 'seal-stone', x: 0, z: 0 }] : [], spawns: [] } },
	};
}

describe('sealOrder', () => {
	it('puts the forest seal before the river seal its door keeps shut', () => {
		expect(sealOrder(ROOMS, START_ROOM)).toEqual([
			{ sealId: 'seal-stone', roomId: 'seal-stone', area: 'forest' },
			{ sealId: 'river-seal', roomId: 'river-seal', area: 'river' },
		]);
	});

	it('reads the order from the sealed doors, not from the order the rooms are written in', () => {
		const rooms = Object.fromEntries(
			[
				tiny('far', [{ id: 'back', side: 'south', offset: 0, to: 'mid', toDoor: 'on', sealedBy: 'first' }], 'second'),
				tiny('mid', [{ id: 'home', side: 'south', offset: 0, to: 'start', toDoor: 'out' }, { id: 'on', side: 'north', offset: 0, to: 'far', toDoor: 'back' }], 'first'),
				tiny('start', [{ id: 'out', side: 'north', offset: 0, to: 'mid', toDoor: 'home' }]),
			].map((r) => [r.id, r]),
		);
		expect(sealOrder(rooms, 'start').map((s) => s.sealId)).toEqual(['first', 'second']);
	});
});

describe('nextSeal', () => {
	it('is the forest seal, then the river seal, then nothing', () => {
		expect(nextSeal(kingdom([]), ROOMS, START_ROOM)?.sealId).toBe('seal-stone');
		expect(nextSeal(kingdom([], ['seal-stone']), ROOMS, START_ROOM)?.sealId).toBe('river-seal');
		expect(nextSeal(kingdom([], ['seal-stone', 'river-seal']), ROOMS, START_ROOM)).toBeNull();
	});
});

describe('openWays', () => {
	const sides = (save: KingdomSave, current: string, roomId = current) =>
		openWays(save, ROOMS, known(save, current))
			.filter((w) => w.roomId === roomId)
			.map((w) => `${w.side}>${w.to}`);

	it('lists every open door from a known room into a room nobody has visited', () => {
		expect(sides(kingdom([]), 'village')).toEqual(['east>pot-corridor', 'north>market-street', 'west>well-yard']);
	});

	it('drops a way once the room behind it is visited', () => {
		const save = kingdom(['village', 'market-street']);
		expect(sides(save, 'village')).toEqual(['east>pot-corridor', 'west>well-yard']);
		expect(sides(save, 'village', 'market-street')).toEqual(['north>back-alley']);
	});

	it('leaves out a door barred by a room state, until a state opens it', () => {
		// The forest edge's shortcut to the woodcutter camp is barred in base on both sides.
		expect(sides(kingdom(['forest-edge']), 'forest-edge')).toEqual(['south>back-alley', 'east>bramble-path']);
		expect(sides(kingdom(['forest-edge'], [], { 'woodcutter-camp': 'cleared' }), 'forest-edge')).toContain('north>woodcutter-camp');
	});

	it('leaves out a sealed door until its seal breaks', () => {
		expect(sides(kingdom(FOREST), 'seal-stone')).toEqual([]);
		expect(sides(kingdom(FOREST, ['seal-stone']), 'seal-stone')).toEqual(['west>willow-gate']);
	});

	it('says which end of the wall a door is at when the wall has two', () => {
		const ways = openWays(kingdom(['woodcutter-camp', 'mossy-bridge', 'forest-edge']), ROOMS, new Set(['woodcutter-camp', 'mossy-bridge', 'forest-edge'])).filter((w) => w.roomId === 'woodcutter-camp');
		expect(ways.map((w) => [w.to, w.side, w.shift])).toEqual([
			['fallen-oak', 'north', 1],
			['hunter-blind', 'north', -1],
		]);
	});
});

describe('wayToward', () => {
	const way = (save: KingdomSave, current: string, to: string) => wayToward(save, ROOMS, known(save, current), current, to);

	it('is the first door out of the known rooms on the shortest open route', () => {
		// village, market street, back alley, forest edge: north beats the long way round by the pot corridor.
		expect(way(kingdom([]), 'village', 'seal-stone')).toEqual({ roomId: 'village', doorId: 'north' });
		expect(way(kingdom(['village', 'market-street', 'back-alley']), 'village', 'seal-stone')).toEqual({ roomId: 'back-alley', doorId: 'north' });
	});

	it('of two routes as short, leads on from the rooms the family has seen', () => {
		// East by the fallen oak and west by the hunter's blind are as long; the east branch is known to its end.
		expect(way(kingdom(EAST_BRANCH), 'woodcutter-camp', 'seal-stone')).toEqual({ roomId: 'mushroom-ring', doorId: 'north' });
	});

	it('goes round a barred door', () => {
		// Bridge mended, toll paid: straight over. Bridge fallen: its north door is barred, and the old ford opens.
		const river = ['willow-gate', 'stepping-stones', 'heron-island', 'fishers-hut', 'weir', 'otter-holt', 'bridge-foot'];
		expect(way(kingdom([...FOREST, ...river], ['seal-stone']), 'bridge-foot', 'river-seal')).toEqual({ roomId: 'bridge-foot', doorId: 'north' });
		expect(way(kingdom([...FOREST, ...river], ['seal-stone'], { 'ruined-bridge': 'fallen' }), 'bridge-foot', 'river-seal')).toEqual({ roomId: 'bridge-foot', doorId: 'west' });
	});

	it('is null for a known room, and when no open door leads there', () => {
		expect(way(kingdom(FOREST), 'village', 'seal-stone')).toBeNull();
		// The river is shut behind the forest seal.
		expect(way(kingdom(FOREST), 'seal-stone', 'river-seal')).toBeNull();
	});
});

describe('nextGoal', () => {
	it('marks the way while the seal room is unknown, then the room', () => {
		expect(nextGoal(kingdom([]), ROOMS, START_ROOM, 'village')).toEqual({ seal: { sealId: 'seal-stone', roomId: 'seal-stone', area: 'forest' }, known: false, way: { roomId: 'village', doorId: 'north' } });
		expect(nextGoal(kingdom(FOREST), ROOMS, START_ROOM, 'village')).toMatchObject({ seal: { sealId: 'seal-stone' }, known: true, way: null });
	});

	it('moves on to the river seal, then to the nearest way not yet taken, and ends when nothing is left (#571)', () => {
		expect(nextGoal(kingdom(FOREST, ['seal-stone']), ROOMS, START_ROOM, 'village')).toMatchObject({ seal: { sealId: 'river-seal', area: 'river' }, known: false, way: { roomId: 'seal-stone', doorId: 'river' } });
		// The village's own other rooms are nearer than the river.
		expect(nextGoal(kingdom(FOREST, ['seal-stone', 'river-seal']), ROOMS, START_ROOM, 'village')).toEqual({ seal: null, known: false, way: { roomId: 'village', doorId: 'east' }, nearest: true });
		expect(nextGoal(kingdom(FOREST, ['seal-stone', 'river-seal']), ROOMS, START_ROOM, 'seal-stone')?.way).toEqual({ roomId: 'seal-stone', doorId: 'river' });
		expect(nextGoal(kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']), ROOMS, START_ROOM, 'village')).toBeNull();
	});
});

describe('the map with ways and the goal', () => {
	const layout = layoutRooms(ROOMS);
	const map = (save: KingdomSave, current: string) => mapRooms(save, ROOMS, current, layout, nextGoal(save, ROOMS, START_ROOM, current));

	it('gives each known room its ways, with the one towards the goal marked', () => {
		const rooms = map(kingdom(['village', 'market-street']), 'village');
		expect(rooms.find((r) => r.roomId === 'village')).toMatchObject({ goal: false, ways: [{ side: 'east', shift: 0, goal: false }, { side: 'west', shift: 0, goal: false }] });
		expect(rooms.find((r) => r.roomId === 'market-street')).toMatchObject({ goal: false, ways: [{ side: 'north', shift: 0, goal: true }] });
	});

	it('marks the seal room once it is known, and no way', () => {
		const rooms = map(kingdom(FOREST), 'village');
		expect(rooms.filter((r) => r.goal).map((r) => r.roomId)).toEqual(['seal-stone']);
		expect(rooms.flatMap((r) => r.ways).filter((w) => w.goal)).toEqual([]);
	});

	it('marks the nearest way once every seal is broken, and nothing once every room is seen', () => {
		const rooms = map(kingdom(FOREST, ['seal-stone', 'river-seal']), 'seal-stone');
		expect(rooms.some((r) => r.goal)).toBe(false);
		expect(rooms.find((r) => r.roomId === 'seal-stone')!.ways).toEqual([{ side: 'west', shift: 0, goal: true, nearest: true }]);
		const done = map(kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']), 'village');
		expect(done.some((r) => r.goal || r.ways.length > 0)).toBe(false);
	});

	it('carries both on to the minimap cells', () => {
		const cells = minimapCells(map(kingdom(['village', 'market-street']), 'village'), 1);
		expect(cells.find((c) => c.roomId === 'market-street')).toMatchObject({ goal: false, ways: [{ side: 'north', goal: true }] });
	});

	it('points at a goal mark the minimap leaves out, from the side it lies on', () => {
		// The seal is nine rows north of the village: past the window.
		const far = map(kingdom(FOREST), 'village');
		expect(missedGoal(far, minimapCells(far, 1))).toBe('north');
		const south = map(kingdom(FOREST), 'seal-stone');
		expect(missedGoal(south, minimapCells(south, 1))).toBeNull();
		// The way on is in the back alley, two rows up: on the full map, off it once the rows are dropped.
		const near = map(kingdom(['village', 'market-street', 'back-alley']), 'village');
		expect(missedGoal(near, minimapCells(near, 1))).toBeNull();
		expect(missedGoal(near, minimapCells(near, 1, 0, 'none'))).toBe('north');
		// From the cellar the way on is the well yard's north door, a row up.
		const cellar = map(kingdom(['village', 'well-yard', 'cellar']), 'cellar');
		expect(cellar.find((r) => r.roomId === 'well-yard')!.ways).toEqual([{ side: 'north', shift: 0, goal: true }]);
		expect(missedGoal(cellar, minimapCells(cellar, 1, 0, 'none'))).toBe('north');
		// A marked room in the rows shown but not among the cells lies east or west: here the village, west of the pot corridor.
		const corridor = map(kingdom(['village', 'well-yard', 'pot-corridor']), 'pot-corridor');
		expect(corridor.find((r) => r.roomId === 'village')!.ways).toContainEqual({ side: 'north', shift: 0, goal: true });
		const row = minimapCells(corridor, 1, 0, 'none').filter((c) => c.roomId !== 'village');
		expect(missedGoal(corridor, row)).toBe('west');
		// No goal, no mark.
		const done = map(kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']), 'village');
		expect(missedGoal(done, minimapCells(done, 1))).toBeNull();
	});
});

describe('the Map tab in words', () => {
	const layout = layoutRooms(ROOMS);
	const setup = () => {
		registerSettingsStrings();
		registerStrings({ 'room.market-street': 'Market street', 'room.seal-stone': 'Seal stone', 'room.village': 'Village' });
	};

	it('names the goal by its region, and where its mark is', () => {
		setup();
		const fresh = kingdom(['village', 'market-street']);
		expect(goalLine(nextGoal(fresh, ROOMS, START_ROOM, 'village'), ROOMS)).toBe('Next: break the forest seal. A way not yet taken leads on from the market street.');
		expect(goalLine(nextGoal(kingdom(FOREST), ROOMS, START_ROOM, 'village'), ROOMS)).toBe('Next: break the forest seal. It waits in the seal stone.');
		expect(goalLine(nextGoal(kingdom(FOREST, ['seal-stone']), ROOMS, START_ROOM, 'village'), ROOMS)).toBe('Next: break the river seal. A way not yet taken leads on from the seal stone.');
		expect(goalLine(nextGoal(kingdom(FOREST, ['seal-stone', 'river-seal']), ROOMS, START_ROOM, 'village'), ROOMS)).toBe('Every seal is broken. A way not yet taken leads on from the village.');
	});

	it('says the castle is still to come only when every room is seen too (#571)', () => {
		setup();
		const all = kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']);
		expect(seenAll(all, ROOMS)).toBe(true);
		expect(goalLine(null, ROOMS, true)).toBe('You have seen every room and broken every seal. The castle is still to come.');
		expect(seenAll(kingdom(Object.keys(ROOMS).slice(1)), ROOMS)).toBe(false);
		expect(goalLine(null, ROOMS, false)).toBe('Every seal is broken. The rooms not yet seen are shut off for now.');
	});

	it('names only the goal when no open way leads to it', () => {
		setup();
		const save = kingdom(['village']);
		expect(goalLine({ seal: nextSeal(save, ROOMS, START_ROOM)!, known: false, way: null }, ROOMS)).toBe('Next: break the forest seal.');
	});

	it("says a room's ways and the goal in its own line, for screen readers", () => {
		setup();
		const save = kingdom(['village', 'market-street']);
		const rooms = mapRooms(save, ROOMS, 'village', layout, nextGoal(save, ROOMS, START_ROOM, 'village'));
		expect(describeRoom(rooms.find((r) => r.roomId === 'village')!, ROOMS)).toBe('Village, the village. As it always was. A way not yet taken leads east and west. You are here.');
		expect(describeRoom(rooms.find((r) => r.roomId === 'market-street')!, ROOMS)).toBe('Market street, the village. As it always was. A way not yet taken leads north. The way to the next seal leads north.');
		// Walls are read north, east, south, west, whatever order the doors are written in.
		const alone = kingdom(['village']);
		const village = mapRooms(alone, ROOMS, 'village', layout, nextGoal(alone, ROOMS, START_ROOM, 'village'))[0]!;
		expect(describeRoom(village, ROOMS)).toContain('A way not yet taken leads north, east and west. The way to the next seal leads north.');
		const forest = kingdom(FOREST);
		const seal = mapRooms(forest, ROOMS, 'village', layout, nextGoal(forest, ROOMS, START_ROOM, 'village')).find((r) => r.roomId === 'seal-stone')!;
		expect(describeRoom(seal, ROOMS)).toBe('Seal stone, the forest. As it always was. The next seal is here.');
	});
});

describe('pointTo', () => {
	const point = (save: KingdomSave, from: string) => pointTo(save, ROOMS, nextGoal(save, ROOMS, START_ROOM, from), from);

	it('leads door by door to the mark on the map, then through it', () => {
		const save = kingdom(['village', 'market-street', 'back-alley']);
		expect(point(save, 'village')).toEqual({ target: { doorId: 'north' }, steps: 2 });
		expect(point(save, 'market-street')).toEqual({ target: { doorId: 'north' }, steps: 1 });
		expect(point(save, 'back-alley')).toEqual({ target: { doorId: 'north' }, steps: 0 });
	});

	it('leads to the seal stone itself in its room', () => {
		expect(point(kingdom(FOREST), 'guardian-glade')).toMatchObject({ target: { doorId: 'north' }, steps: 1 });
		expect(point(kingdom(FOREST), 'seal-stone')).toEqual({ target: { propId: 'seal-stone' }, steps: 0 });
	});

	it('has nowhere to lead once everything is seen', () => {
		expect(point(kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']), 'river-seal')).toBeNull();
	});

	it('names a door of the heir\'s own room from every room, whatever is left to find', () => {
		const all = Object.keys(ROOMS);
		for (const missing of all) {
			const save = kingdom(all.filter((id) => id !== missing), ['seal-stone', 'river-seal']);
			for (const from of all.filter((id) => id !== missing)) {
				const at = point(save, from);
				if (at) expect(ROOMS[from]!.doors.map((d) => ({ doorId: d.id })), `${missing} from ${from}`).toContainEqual(at.target);
			}
		}
	});
});

describe('pointerGoal', () => {
	const goal = (save: KingdomSave, from: string) => pointerGoal(save, ROOMS, START_ROOM, from);
	const point = (save: KingdomSave, from: string) => pointTo(save, ROOMS, goal(save, from), from);

	it('follows the pots before the back alley, though the village has other ways untaken (#571)', () => {
		expect(goal(kingdom([]), 'village')).toEqual({ seal: null, known: false, way: { roomId: 'village', doorId: 'east' }, nearest: true });
		expect(point(kingdom(['village', 'pot-corridor']), 'village')).toEqual({ target: { doorId: 'east' }, steps: 1 });
		expect(point(kingdom(['village', 'pot-corridor', 'dash-gap']), 'dash-gap')).toEqual({ target: { doorId: 'north' }, steps: 0 });
	});

	it('leads an heir who went north first on to the back alley, not back to the pots', () => {
		expect(point(kingdom(['village', 'market-street']), 'market-street')).toEqual({ target: { doorId: 'north' }, steps: 0 });
	});

	it('takes the nearest way once the teaching rooms are seen', () => {
		expect(point(kingdom(['village', 'pot-corridor', 'dash-gap', 'cracked-wall']), 'cracked-wall')).toEqual({ target: { doorId: 'west' }, steps: 0 });
	});

	it("is the map star's goal from the back alley on, to the end", () => {
		for (const save of [kingdom(['village', 'market-street', 'back-alley']), kingdom(FOREST), kingdom(FOREST, ['seal-stone', 'river-seal']), kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal'])]) {
			expect(goal(save, 'village')).toEqual(nextGoal(save, ROOMS, START_ROOM, 'village'));
		}
		expect(goal(kingdom(Object.keys(ROOMS), ['seal-stone', 'river-seal']), 'village')).toBeNull();
	});
});

describe('pointerTo, while a keeper bars its seal', () => {
	const ALL = Object.keys(ROOMS);
	const point = (save: KingdomSave, from: string) => pointerTo(save, ROOMS, START_ROOM, from);
	/** The keeper as the family knows it: how it ended for some heir, this generation's or an earlier one's. */
	const met = (save: KingdomSave, id: string, outcome: 'spared' | 'slain' | 'paid', generation: number) => {
		save.generation = 2;
		save.guardians[id] = { met: [generation], fought: 1, spared: +(outcome === 'spared'), slain: +(outcome === 'slain'), paid: +(outcome === 'paid'), gifted: false, lastOutcome: outcome, disposition: outcome === 'spared' ? 'friendly' : outcome === 'slain' ? 'hostile' : 'wary', deeds: [{ generation, heirName: 'Aldric', outcome }] };
		return save;
	};
	const silted = () => kingdom(ALL, ['seal-stone'], { 'old-ford': 'silted' });

	it('leads to the stag, and to the stone once it is settled', () => {
		expect(point(kingdom(FOREST), 'stag-approach')).toMatchObject({ target: { doorId: 'north' } });
		expect(point(kingdom(FOREST), 'guardian-glade')).toEqual({ target: { spawnId: 'old-stag' }, steps: 0 });
		expect(point(kingdom(FOREST), 'seal-stone')).toEqual({ target: { doorId: 'south' }, steps: 1 });
		for (const outcome of ['spared', 'slain'] as const) {
			const save = met(kingdom(FOREST), 'old-stag', outcome, 2);
			expect(point(save, 'guardian-glade')).toEqual({ target: { doorId: 'north' }, steps: 1 });
			expect(point(save, 'seal-stone')).toEqual({ target: { propId: 'seal-stone' }, steps: 0 });
		}
		// A later heir faces it, or the fawn, again.
		expect(point(met(kingdom(FOREST), 'old-stag', 'slain', 1), 'seal-stone')).toEqual({ target: { doorId: 'south' }, steps: 1 });
	});

	it('leads to the troll and not round it by the ford, and to the seal once it is settled', () => {
		expect(point(silted(), 'toll-house')).toEqual({ target: { doorId: 'east' }, steps: 2 });
		expect(point(silted(), 'bridge-foot')).toEqual({ target: { doorId: 'north' }, steps: 1 });
		expect(point(silted(), 'ruined-bridge')).toEqual({ target: { spawnId: 'troll' }, steps: 0 });
		expect(point(silted(), 'river-seal')).toEqual({ target: { doorId: 'south' }, steps: 1 });
		for (const outcome of ['spared', 'paid', 'slain'] as const) {
			const save = met(silted(), 'troll', outcome, 2);
			expect(point(save, 'toll-house')).toEqual({ target: { doorId: 'ford' }, steps: 2 });
			expect(point(save, 'ruined-bridge')).toEqual({ target: { doorId: 'north' }, steps: 1 });
			expect(point(save, 'river-seal')).toEqual({ target: { propId: 'river-seal' }, steps: 0 });
		}
	});

	it('goes on past a friendly keeper, which lets the heir by, but not round it', () => {
		const save = met(silted(), 'troll', 'spared', 1);
		expect(point(save, 'toll-house')).toEqual({ target: { doorId: 'east' }, steps: 2 });
		expect(point(save, 'ruined-bridge')).toEqual({ target: { doorId: 'north' }, steps: 0 });
		expect(point(save, 'river-seal')).toEqual({ target: { doorId: 'south' }, steps: 1 });
		// Paid last time, it wants its toll again.
		expect(point(met(silted(), 'troll', 'paid', 1), 'ruined-bridge')).toEqual({ target: { spawnId: 'troll' }, steps: 0 });
	});

	it('goes by the ford once an earlier heir slew the troll for good', () => {
		const save = met(kingdom(ALL, ['seal-stone'], { 'ruined-bridge': 'fallen' }), 'troll', 'slain', 1);
		expect(point(save, 'bridge-foot')).toMatchObject({ target: { doorId: 'west' } });
		expect(point(save, 'river-seal')).toEqual({ target: { propId: 'river-seal' }, steps: 0 });
	});
});

describe('nearestWay', () => {
	it('is the open way with the fewest doors to it', () => {
		const save = kingdom(['village', 'market-street', 'back-alley', 'forest-edge'], ['seal-stone', 'river-seal']);
		const from = (id: string) => nearestWay(save, ROOMS, known(save, id), id);
		expect(from('forest-edge')).toEqual({ roomId: 'forest-edge', doorId: 'east' });
		expect(from('village')).toEqual({ roomId: 'village', doorId: 'east' });
	});
});

describe('goalShown', () => {
	it('keeps the star off the minimap until the family has seen the back alley, where the pot trail and the north road meet (#572)', () => {
		expect(goalShown(kingdom([]), 'village')).toBe(false);
		expect(goalShown(kingdom(['village', 'pot-corridor', 'dash-gap', 'cracked-wall', 'market-street']), 'market-street')).toBe(false);
		expect(goalShown(kingdom(['village', 'market-street']), 'back-alley')).toBe(true);
		expect(goalShown(kingdom(['village', 'back-alley']), 'village')).toBe(true);
	});

	it('names a room that exists', () => {
		expect(ROOMS[GOAL_FROM_ROOM]).toBeDefined();
	});
});
