import { layShore, type Shore } from '@art/kit/living/shore';
import { describe, expect, it } from 'vitest';
import { floorPlan, groundInput } from './floor-plan';
import type { Rect } from './geometry';
import { FALL_MARGIN } from './pits';
import { ROOMS } from './rooms';
import type { RoomStateId } from '@core/types';

/** Every outdoor room in every state it can be in, with its drawn edges. */
const rooms = Object.values(ROOMS).flatMap((def) =>
	Object.entries(def.states).flatMap(([id, state]) => {
		const wet = def.area === 'river';
		const input = groundInput(def, state, floorPlan(def, state, id as RoomStateId, wet), wet);
		return input ? [{ name: `${def.id} ${id}`, def, state, input }] : [];
	}),
);

/** How far inside a rectangle a point is, metres: below 0 outside it. */
const within = (r: Rect, x: number, z: number) => Math.min(r.w / 2 - Math.abs(x - r.x), r.d / 2 - Math.abs(z - r.z));

const lay = (s: Shore, def: { size: { width: number; depth: number } }, seed: number) => layShore(s, def.size.width, def.size.depth, seed);

describe('drawn edges of water and pits (#639)', () => {
	it('never draws ground where the heir would fall', () => {
		let checked = 0;
		const wrong: string[] = [];
		for (const { name, def, state, input } of rooms) {
			const gaps = state.blocks.filter((b) => b.kind === 'gap');
			for (const [n, s] of input.shores.entries()) {
				for (const { at } of lay(s, def, input.seed + n * 101).caps) {
					for (let i = 0; i < 6; i += 2) {
						checked++;
						if (gaps.some((g) => within(g, at[i]!, at[i + 1]!) >= FALL_MARGIN)) wrong.push(`${name} at ${at[i]!.toFixed(2)}, ${at[i + 1]!.toFixed(2)}`);
					}
				}
			}
		}
		expect(checked).toBeGreaterThan(1000);
		expect(wrong).toEqual([]);
	});

	it('never draws an edge back on solid floor', () => {
		const wrong: string[] = [];
		for (const { name, def, input } of rooms) {
			for (const [n, s] of input.shores.entries()) {
				for (const l of lay(s, def, input.seed + n * 101).lines) {
					if (!input.cut.some((r) => within(r, l.x0, l.z0) >= -1e-3)) wrong.push(`${name} at ${l.x0.toFixed(2)}, ${l.z0.toFixed(2)}`);
				}
			}
		}
		expect(wrong).toEqual([]);
	});

	it('keeps the edge straight under the ends of boards', () => {
		let checked = 0;
		for (const { name, def, input } of rooms) {
			for (const [n, s] of input.shores.entries()) {
				for (const l of lay(s, def, input.seed + n * 101).lines) {
					if (!s.decks?.some((r) => within(r, l.x0, l.z0) >= 0)) continue;
					checked++;
					const reach = Math.min(...s.area.filter((r) => within(r, l.x0, l.z0) >= -1e-3).map((r) => within(r, l.x0, l.z0)));
					expect(reach, name).toBeLessThan(0.06);
				}
			}
		}
		expect(checked).toBeGreaterThan(0);
	});
});
