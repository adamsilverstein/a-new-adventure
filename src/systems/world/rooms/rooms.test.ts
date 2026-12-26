import { describe, expect, it } from 'vitest';
import type { SpawnDef } from './types';
import { changeableRooms, doorBlocked, FOREST_ROOMS, FOREST_SETS, MAX_DASH_GAP, reachableRooms, ROOMS, START_ROOM, validateRooms } from '.';

describe('room data', () => {
	it('is internally consistent', () => {
		expect(validateRooms()).toEqual([]);
		expect(ROOMS[START_ROOM]).toBeDefined();
	});

	it('flags one-way doors and changed states without a tell', () => {
		const village = ROOMS.village!;
		const broken = {
			village: { ...village, doors: [{ id: 'east', side: 'east' as const, offset: 0, to: 'nowhere', toDoor: 'x' }] },
			bad: { ...village, id: 'bad', doors: [], states: { base: village.states.base, odd: { ...village.states.base } } },
		};
		const problems = validateRooms(broken);
		expect(problems.some((p) => p.includes('unknown room nowhere'))).toBe(true);
		expect(problems.some((p) => p.includes('needs a door tell'))).toBe(true);
	});

	it('lists rooms that can change between generations', () => {
		// The M1 village set plus each forest set as its states land.
		expect(changeableRooms().map((r) => r.id)).toEqual(expect.arrayContaining(['market-street', 'pot-corridor', 'well-yard', ...FOREST_SETS.a, ...FOREST_SETS.b]));
	});

	it('has the village plus eight rooms, fifteen forest rooms and fifteen river rooms, all reachable from home', () => {
		expect(Object.keys(ROOMS)).toHaveLength(39);
		expect(reachableRooms().size).toBe(39);
	});

	it('reaches every forest room from the village through open base-state doors', () => {
		const seen = new Set<string>();
		const queue = [START_ROOM];
		while (queue.length) {
			const id = queue.shift()!;
			if (seen.has(id)) continue;
			seen.add(id);
			const room = ROOMS[id]!;
			const blocked = room.states.base.blockedDoors ?? [];
			for (const door of room.doors) if (!blocked.includes(door.id)) queue.push(door.to);
		}
		for (const room of FOREST_ROOMS) expect(seen.has(room.id), room.id).toBe(true);
	});

	it('enters the forest from the back alley and splits it between the two level teams', () => {
		expect(ROOMS['back-alley']!.doors.find((d) => d.to === 'forest-edge')).toBeDefined();
		expect(FOREST_ROOMS).toHaveLength(15);
		expect(FOREST_ROOMS.every((r) => r.area === 'forest' && r.map)).toBe(true);
		expect([...FOREST_SETS.a, ...FOREST_SETS.b].sort()).toEqual(FOREST_ROOMS.map((r) => r.id).sort());
	});

	it('gives every room a map cell, with the village south of the forest', () => {
		for (const room of Object.values(ROOMS)) expect(room.map, room.id).toBeDefined();
		const village = Object.values(ROOMS).filter((r) => r.area === 'village');
		expect(village.every((r) => r.map!.y >= 0)).toBe(true);
	});

	it('blocks the woodcutter shortcut on both sides in base', () => {
		expect(ROOMS['woodcutter-camp']!.states.base.blockedDoors).toEqual(['shortcut']);
		expect(ROOMS['forest-edge']!.states.base.blockedDoors).toEqual(['shortcut']);
	});

	it('flags shared map cells and chains from unknown states', () => {
		const edge = ROOMS['forest-edge']!;
		const bad = {
			'forest-edge': { ...edge, doors: [], states: { base: { ...edge.states.base, from: ['nowhere'] } } },
			other: { ...edge, id: 'other', doors: [] },
		};
		const problems = validateRooms(bad);
		expect(problems.some((p) => p.includes('map cell 0,-1 is taken by forest-edge'))).toBe(true);
		expect(problems.some((p) => p.includes('unknown state nowhere'))).toBe(true);
	});

	it('covers each onboarding beat once, in a chain from the village', () => {
		const beats = Object.values(ROOMS).flatMap((r) => (r.onboarding ? [[r.onboarding, r.id]] : []));
		expect(Object.fromEntries(beats)).toEqual({
			pots: 'village',
			'pot-corridor': 'pot-corridor',
			'dash-gap': 'dash-gap',
			'cracked-wall': 'cracked-wall',
		});
		const leadsTo = (from: string, to: string) => ROOMS[from]!.doors.some((d) => d.to === to);
		expect(leadsTo('village', 'pot-corridor') && leadsTo('pot-corridor', 'dash-gap') && leadsTo('dash-gap', 'cracked-wall')).toBe(true);
	});

	it('hides a chest behind the cracked wall', () => {
		const props = ROOMS['cracked-wall']!.states.base.props;
		expect(props.find((p) => p.kind === 'cracked-wall')).toBeDefined();
		expect(props.find((p) => p.kind === 'hidden-chest')).toBeDefined();
	});

	it('puts the bank and inherited chest at the family house', () => {
		const kinds = ROOMS.village!.states.base.props.map((p) => p.kind);
		expect(kinds).toEqual(expect.arrayContaining(['house', 'bank', 'inherited-chest']));
	});

	it('places the four village witnesses and the fisher child for story/', () => {
		const npcs = Object.values(ROOMS).flatMap((r) => (r.states.base.npcs ?? []).map((n) => [n.role, r.id]));
		expect(Object.fromEntries(npcs)).toEqual({ elder: 'village', child: 'village', widow: 'back-alley', shopkeeper: 'market-street', 'fisher-child': 'fishers-hut' });
	});

	it('flags NPCs that crowd a door, a prop or a wall', () => {
		const village = ROOMS.village!;
		const base = village.states.base;
		const crowd = (x: number, z: number) =>
			validateRooms({ village: { ...village, doors: [], states: { base: { ...base, npcs: [{ id: 'n', role: 'elder', x, z }] } } } }).filter((p) => p.includes('npc'));
		expect(crowd(0.3, -2.2)).toEqual([]);
		// Pot-3 stands at (0, 0.2).
		expect(crowd(0.5, 0.5).some((p) => p.includes('prop pot-3'))).toBe(true);
		// The oak's trunk is at (2, -4.5).
		expect(crowd(2, -4.5).some((p) => p.includes('block oak'))).toBe(true);
		const withDoor = { village: { ...village, states: { base: { ...base, npcs: [{ id: 'n', role: 'elder', x: -13.6, z: 1 }] } } } };
		expect(validateRooms(withDoor).some((p) => p.includes('npc n is within 2 m of the west door'))).toBe(true);
	});

	it('flags gaps too wide to dash and props outside the room', () => {
		const village = ROOMS.village!;
		const base = village.states.base;
		const bad = {
			village: {
				...village,
				states: {
					base: {
						...base,
						blocks: [{ id: 'g', kind: 'gap' as const, x: 0, z: 0, w: MAX_DASH_GAP + 1, d: 4 }],
						props: [{ id: 'far', kind: 'pot' as const, x: 99, z: 0 }],
					},
				},
			},
		};
		const problems = validateRooms(bad);
		expect(problems.some((p) => p.includes('wider than a dash'))).toBe(true);
		expect(problems.some((p) => p.includes('far is outside'))).toBe(true);
	});

	it('flags spawns right inside a door', () => {
		const corridor = ROOMS['pot-corridor']!;
		const base = corridor.states.base;
		const bad = { [corridor.id]: { ...corridor, states: { base: { ...base, spawns: [{ id: 'c', kind: 'caster', x: 0, z: 0 }] as SpawnDef[] } } } };
		// The corridor is 22 m long, so a caster in the middle is 9.5 m from each arrival point: fine.
		expect(validateRooms(bad).filter((p) => p.includes('spawn'))).toEqual([]);
		bad[corridor.id]!.states.base.spawns = [{ id: 'r', kind: 'rusher', x: 6, z: 0 }];
		expect(validateRooms(bad).some((p) => p.includes('spawn r is within 6 m of the east door'))).toBe(true);
		// A tank sleeps until the heir is 7 m off, so it is never woken by the door.
		bad[corridor.id]!.states.base.spawns = [{ id: 't', kind: 'tank', x: 3, z: 0 }];
		expect(validateRooms(bad).some((p) => p.includes('spawn t is within 7 m of the east door'))).toBe(true);
	});

	it('flags two tanks in one room, and puts one on each way through the far river', () => {
		const corridor = ROOMS['pot-corridor']!;
		const spawns: SpawnDef[] = [{ id: 'a', kind: 'tank', x: 0, z: -2 }, { id: 'b', kind: 'tank', x: 0, z: 2 }];
		expect(validateRooms({ [corridor.id]: { ...corridor, states: { base: { ...corridor.states.base, spawns } } } }).filter((p) => p.includes('more than one tank'))).toHaveLength(2);
		// Both sides of bridge-foot, and the ford behind the slain troll (#570). In every state, or a flood would lose it.
		const rooms = Object.values(ROOMS).filter((r) => Object.values(r.states).some((s) => s.spawns.some((x) => x.kind === 'tank')));
		expect(rooms.map((r) => r.id).sort()).toEqual(['old-ford', 'otter-holt', 'toll-house']);
		for (const r of rooms) for (const [id, s] of Object.entries(r.states)) expect(s.spawns.filter((x) => x.kind === 'tank'), `${r.id}/${id}`).toHaveLength(1);
	});
});

describe('doorBlocked', () => {
	it('bars the woodcutter shortcut from both sides until the camp is cleared', () => {
		expect(doorBlocked(ROOMS, 'forest-edge', 'base', 'shortcut', 'base')).toBe(true);
		expect(doorBlocked(ROOMS, 'woodcutter-camp', 'base', 'shortcut', 'base')).toBe(true);
		expect(doorBlocked(ROOMS, 'forest-edge', 'overgrown', 'shortcut', 'base')).toBe(true);
		expect(doorBlocked(ROOMS, 'forest-edge', 'base', 'shortcut', 'cleared')).toBe(false);
		expect(doorBlocked(ROOMS, 'forest-edge', 'scorched', 'shortcut', 'scorched')).toBe(false);
		expect(doorBlocked(ROOMS, 'woodcutter-camp', 'cleared', 'shortcut', 'overgrown')).toBe(false);
	});

	it('leaves ordinary doors open', () => {
		expect(doorBlocked(ROOMS, 'forest-edge', 'base', 'east', 'base')).toBe(false);
	});
});
