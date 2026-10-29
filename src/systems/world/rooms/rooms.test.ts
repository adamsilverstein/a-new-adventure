import { describe, expect, it } from 'vitest';
import { changeableRooms, MAX_DASH_GAP, reachableRooms, ROOMS, START_ROOM, validateRooms } from '.';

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
		expect(changeableRooms().map((r) => r.id).sort()).toEqual(['market-street', 'pot-corridor', 'well-yard']);
	});

	it('has the village plus eight rooms, all reachable from home', () => {
		expect(Object.keys(ROOMS)).toHaveLength(9);
		expect(reachableRooms().size).toBe(9);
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
});
