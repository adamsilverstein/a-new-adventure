import { MAX_GLOWS } from '@art/look/atmosphere';
import { describe, expect, it } from 'vitest';
import { lightRoom } from './lamps';
import { ROOMS } from './rooms';

const states = Object.values(ROOMS).flatMap((def) => Object.entries(def.states).map(([id, state]) => ({ def, id, state })));

describe('room lights (#573)', () => {
	it('never asks for more lights than the shader has', () => {
		for (const { def, id, state } of states) for (const given of [0, 750]) expect(lightRoom(def, state, given).glows.length, `${def.id} ${id} ${given}`).toBeLessThanOrEqual(MAX_GLOWS);
	});

	it('stands every lantern on something solid of its own height', () => {
		for (const { def, id, state } of states) {
			for (const lamp of state.lamps ?? []) {
				const under = state.blocks.find((b) => b.h === lamp.y && Math.abs(lamp.x - b.x) <= b.w / 2 && Math.abs(lamp.z - b.z) <= b.d / 2);
				expect(under, `${def.id} ${id} at ${lamp.x}, ${lamp.z}`).toBeDefined();
			}
		}
	});

	it('lights the posts by the village path one after another, once the house is done (#700)', () => {
		const village = ROOMS.village!;
		const count = (given: number) => {
			const names: string[] = [];
			lightRoom(village, village.states.base, given).group.traverse((o) => names.push(o.name));
			return [names.filter((n) => n === 'kit:lantern-post').length, names.filter((n) => n === 'lantern-glass').length];
		};
		expect([0, 149, 150, 350, 550, 750].map(count)).toEqual([[0, 0], [0, 0], [3, 0], [3, 1], [3, 2], [3, 3]]);
	});

	it('puts the camp fire out once the camp has burnt down', () => {
		const camp = ROOMS['woodcutter-camp']!;
		expect(lightRoom(camp, camp.states.base).glows).toHaveLength(1);
		expect(lightRoom(camp, camp.states.scorched!).glows).toHaveLength(0);
	});
});
