import { bankSteps, layShore, type Shore } from '@art/kit/living/shore';
import { BRIDGE_WATER_DEPTH } from '@art/kit/river/index';
import { Color, LinearSRGBColorSpace } from 'three';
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

	it('takes every bank of deep water down past the lowest water, under the bridge', () => {
		for (const over of ['ground', 'ford'] as const) expect(bankSteps({ kind: 'deep', over }).at(-1)!.y).toBeLessThan(-BRIDGE_WATER_DEPTH);
	});

	it('makes a dry drop black from just below its rim, with no ledge for the sun to pick out', () => {
		const steps = bankSteps({ kind: 'pit', over: 'ground' });
		const light = (hex: number) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, LinearSRGBColorSpace).l;
		for (const { y, colour } of steps) if (y <= -0.2) expect(light(colour), `${y}`).toBeLessThan(0.006);
		for (const [i, b] of steps.entries()) {
			const a = steps[i - 1];
			if (a) expect((a.y - b.y) / Math.max(0.01, b.out - a.out), `${b.y}`).toBeGreaterThan(3);
		}
	});

	it('draws the edge of a drop within 0.2 m of where the heir falls, but for the odd inner corner', () => {
		const off: number[] = [];
		for (const { def, state, input } of rooms) {
			// Rails and walls keep the heir from the river under the bridge.
			if (def.id === 'ruined-bridge') continue;
			const gaps = state.blocks.filter((b) => b.kind === 'gap' || b.kind === 'plank');
			for (const [n, s] of input.shores.entries()) {
				if (s.kind === 'ford') continue;
				for (const l of lay(s, def, input.seed + n * 101).lines) {
					// Boards lie over the edge here, and it runs straight under them.
					if (l.over !== 'ground' || s.decks?.some((r) => within(r, l.x0, l.z0) >= -0.3)) continue;
					off.push(FALL_MARGIN - Math.max(...gaps.map((g) => within(g, l.x0, l.z0))));
				}
			}
		}
		expect(off.length).toBeGreaterThan(1000);
		expect(Math.min(...off)).toBeGreaterThan(0);
		expect(Math.max(...off)).toBeLessThan(0.301);
		expect(off.filter((o) => o <= 0.201).length / off.length).toBeGreaterThan(0.97);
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
