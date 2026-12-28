import { MAX_GLOWS } from '@art/look/atmosphere';
import { Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { lightRoom } from './lamps';
import { ROOMS } from './rooms';

const states = Object.values(ROOMS).flatMap((def) => Object.entries(def.states).map(([id, state]) => ({ def, id, state })));

describe('room lights (#573)', () => {
	it('never asks for more lights than the shader has', () => {
		for (const { def, id, state } of states) for (const given of [0, 750]) expect(lightRoom(def, state, undefined, given).glows.length, `${def.id} ${id} ${given}`).toBeLessThanOrEqual(MAX_GLOWS);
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
			lightRoom(village, village.states.base, undefined, given).group.traverse((o) => names.push(o.name));
			return [names.filter((n) => n === 'kit:lantern-post').length, names.filter((n) => n === 'lantern-glass').length];
		};
		expect([0, 149, 150, 350, 550, 750].map(count)).toEqual([[0, 0], [0, 0], [3, 0], [3, 1], [3, 2], [3, 3]]);
	});

	it('puts the camp fire out once the camp has burnt down', () => {
		const camp = ROOMS['woodcutter-camp']!;
		expect(lightRoom(camp, camp.states.base).glows).toHaveLength(1);
		expect(lightRoom(camp, camp.states.scorched!).glows).toHaveLength(0);
	});

	it('leaves the fire ring at the bridge foot dark until an heir lights it (#806)', () => {
		const foot = ROOMS['bridge-foot']!;
		for (const state of Object.values(foot.states)) {
			const flames = (fires?: Set<string>) => {
				let n = 0;
				const { group, glows } = lightRoom(foot, state, undefined, 0, fires);
				group.traverse((o) => void (o.name === 'campfire-flame' && n++));
				return { n, glows: glows.length };
			};
			const cold = flames();
			expect(cold.n).toBe(0);
			expect(flames(new Set(['fire-ring']))).toEqual({ n: 3, glows: cold.glows + 1 });
		}
	});

	it('lights the windows by the river until fire or flood drives people out', () => {
		const toll = ROOMS['toll-house']!;
		const built = () => {
			const house = new Group();
			house.add(new Mesh());
			house.position.set(3, 0, -2);
			house.userData.panes = [{ x: 1, y: 1.5, z: 2, w: 0.7, h: 0.7 }];
			return new Group().add(house);
		};
		const lit = lightRoom(toll, toll.states.base, built());
		expect(lit.group.children.filter((o) => o.name === 'lit-window').map((o) => o.position.toArray())).toEqual([[4, 1.5, 0]]);
		expect(lit.glows).toHaveLength(1);
		for (const state of [toll.states.scorched!, toll.states.flooded!]) expect(lightRoom(toll, state, built()).glows).toHaveLength(0);
	});

	it('lights the village\'s windows by night, and never more than the shader has room for', () => {
		const village = ROOMS.village!;
		const houses = () => new Group().add(...[-8, 0, 8].map((x) => {
			const house = new Group().add(new Mesh());
			house.position.x = x;
			house.userData.panes = [{ x: 0, y: 1.5, z: 2, w: 0.7, h: 0.7 }];
			return house;
		}));
		const lit = (night: boolean, given = 0) => lightRoom(village, village.states.base, houses(), given, undefined, night);
		const windows = (night: boolean) => lit(night).group.children.filter((o) => o.name === 'lit-window').length;
		expect([windows(false), windows(true)]).toEqual([0, 3]);
		for (const given of [0, 100, 250, 500, 750]) expect(lit(true, given).glows.length, `${given}`).toBeLessThanOrEqual(MAX_GLOWS);
	});
});
