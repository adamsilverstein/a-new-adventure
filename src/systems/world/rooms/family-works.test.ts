import { describe, expect, it } from 'vitest';
import { doorPosition, inRect } from '../geometry';
import { GIVE_SPOTS, LAMP_ROOMS, PATH_POSTS, riverLamps } from './family-works';
import { RIVER_ROOMS, ROOMS } from '.';

const DONE = 750;
const states = RIVER_ROOMS.flatMap(({ id }) => Object.entries(ROOMS[id]!.states).map(([name, state]) => ({ def: ROOMS[id]!, name, state })));

describe('the lamps along the river (#700)', () => {
	it('reaches every river room once', () => {
		expect(LAMP_ROOMS.flat().sort()).toEqual(RIVER_ROOMS.map((r) => r.id).sort());
	});

	it('lights a third of the rooms at each step', () => {
		const lit = (given: number) => LAMP_ROOMS.map((row) => row.filter((id) => riverLamps(ROOMS[id]!, ROOMS[id]!.states.base, given).length).length > 0);
		expect([150, 350, 550, 750].map(lit)).toEqual([[false, false, false], [true, false, false], [true, true, false], [true, true, true]]);
	});

	it('has a light by every door, in every state', () => {
		for (const { def, name, state } of states) {
			const all = [...(state.lamps ?? []), ...riverLamps(def, state, DONE)];
			for (const door of def.doors) {
				// The ferry puts in across the water, with no floor for one on either side.
				if (door.id === 'ferry') continue;
				const at = doorPosition(def, door);
				expect.soft(Math.min(...all.map((l) => Math.hypot(l.x - at.x, l.z - at.z))), `${def.id} ${name} ${door.id}`).toBeLessThan(4.5);
			}
		}
	});

	it('stands them on open floor, out of the water and out of the way through', () => {
		for (const { def, name, state } of states) {
			for (const lamp of riverLamps(def, state, DONE)) {
				expect.soft(state.blocks.filter((b) => inRect(lamp, b, -0.3)).map((b) => b.id ?? b.kind), `${def.id} ${name}`).toEqual([]);
				for (const door of def.doors) {
					const at = doorPosition(def, door);
					const across = door.side === 'north' || door.side === 'south' ? lamp.x - at.x : lamp.z - at.z;
					const deep = door.side === 'north' || door.side === 'south' ? lamp.z - at.z : lamp.x - at.x;
					expect.soft(Math.abs(across) > (door.width ?? 2) / 2 || Math.abs(deep) > 3, `${def.id} ${name} ${door.id}`).toBe(true);
				}
			}
		}
	});
});

describe('giving in the village (#700)', () => {
	const village = ROOMS.village!;
	it('keeps the prompts out of reach of where a run starts', () => {
		for (const spot of Object.values(GIVE_SPOTS)) expect(Math.hypot(spot.x - village.spawn.x, spot.z - village.spawn.z)).toBeGreaterThan(1.2);
	});

	it('stands the posts clear of everything else', () => {
		for (const post of PATH_POSTS) {
			for (const b of village.states.base.blocks) expect(inRect(post, b, -0.4)).toBe(false);
			for (const p of [...village.states.base.props.filter((p) => p.kind !== 'house'), { ...village.spawn, id: 'spawn' }]) expect(Math.hypot(p.x - post.x, p.z - post.z), p.id).toBeGreaterThan(1.1);
		}
	});
});
