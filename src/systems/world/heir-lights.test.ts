import { describe, expect, it } from 'vitest';
import { DRIFT_FROM, HEIR_LIGHTS_ROOM, type HeirLight, heirGlows, heirLights, PAINTED } from './heir-lights';
import { ROOMS } from './rooms';

const def = ROOMS[HEIR_LIGHTS_ROOM]!;
const states = Object.entries(def.states);
const family = (n: number) => Array.from({ length: n }, (_, i) => ({ cause: 'died' as const, heirName: `Heir ${i + 1}` }));
const apart = (lights: HeirLight[]) => Math.min(...lights.flatMap((a, i) => lights.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));

describe('a light for every heir (#780)', () => {
	it('has one for each who fell, and none for those who came home', () => {
		const history = [...family(3), { cause: 'banked' as const, heirName: 'Home' }];
		const lights = heirLights(def, def.states.base, history);
		expect(lights.map((l) => l.name)).toEqual(['Heir 3', 'Heir 2', 'Heir 1']);
	});

	it('gives a first heir three small ones without a name, which throw no light', () => {
		for (const [id, state] of states) {
			const lights = heirLights(def, state!, []);
			expect(lights.map((l) => l.name), id).toEqual([null, null, null]);
			expect(lights.every((l) => l.size < 0.7)).toBe(true);
			expect(heirGlows(lights)).toEqual([]);
		}
	});

	it('floats every one of them on open water in every state, however many', () => {
		for (const [id, state] of states) {
			const water = state!.blocks.filter((b) => b.kind === 'water');
			const things = state!.blocks.filter((b) => b.kind !== 'water');
			for (const n of [1, 5, 12, DRIFT_FROM - 1, DRIFT_FROM, 40, 60]) {
				const lights = heirLights(def, state!, family(n));
				if (n <= 40) expect(lights, `${id}, ${n} heirs`).toHaveLength(n);
				for (const l of lights) {
					expect(water.some((b) => Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.z - b.z) < b.d / 2)).toBe(true);
					expect(things.some((b) => Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.z - b.z) < b.d / 2)).toBe(false);
				}
			}
		}
	});

	it('shows all of a long line, most of them in a drift at the far bank', () => {
		const lights = heirLights(def, def.states.base, family(40));
		expect(lights).toHaveLength(40);
		const drift = lights.slice(8);
		expect(Math.max(...drift.map((l) => l.z))).toBeLessThan(-3);
		expect(apart(drift)).toBeGreaterThan(0.2);
	});

	it('paints three at most, the newest', () => {
		const lights = heirLights(def, def.states.base, family(30));
		const glows = heirGlows(lights);
		expect(glows).toHaveLength(PAINTED);
		expect(glows[0]).toMatchObject({ x: lights[0]!.x, z: lights[0]!.z });
	});
});
