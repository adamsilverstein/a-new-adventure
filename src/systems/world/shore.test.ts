import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { bankSteps, layShore, type Shore } from '@art/kit/living/shore';
import { BRIDGE_WATER_DEPTH } from '@art/kit/river/index';
import { finish } from '@art/kit/living/field';
import { Color, LinearSRGBColorSpace, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { floorPlan, groundInput } from './floor-plan';
import type { Rect } from './geometry';
import { prepareGround } from './living';
import { FALL_MARGIN } from './pits';
import { ROOMS } from './rooms';
import outlines from './shore-outlines.json';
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

const digest = (of: unknown) => createHash('sha1').update(JSON.stringify(of)).digest('hex').slice(0, 12);

/**
 * The drawn outline of every opening before small pools got a rule of their own, by how the opening is laid out.
 * After changing the shores on purpose, record them again: `RECORD_SHORES=1 npx vitest run src/systems/world/shore.test.ts`.
 */
const recorded: Record<string, string> = outlines;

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

	it('draws a small pool, and shapes nothing else differently for it (#785)', () => {
		const pools = new Map<string, number>();
		const moved: string[] = [];
		let compared = 0;
		for (const { name, def, input } of rooms) {
			for (const [n, s] of input.shores.entries()) {
				const seed = input.seed + n * 101;
				const small = s.kind === 'ford' ? s.area.filter((r) => Math.max(r.w, r.d) < 2) : [];
				const { caps } = lay(s, def, seed);
				const middle = ({ at: [ax, az, bx, bz, cx, cz] }: (typeof caps)[number]) => [(ax + bx + cx) / 3, (az + bz + cz) / 3] as const;
				for (const r of small) {
					let ground = 0;
					for (const cap of caps) {
						const [ax, az, bx, bz, cx, cz] = cap.at;
						if (within(r, ...middle(cap)) > 0) ground += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
					}
					pools.set(`${name} at ${r.x}, ${r.z}`, ground / (r.w * r.d));
				}
				// Only an opening that is still laid out as it was when the outlines were recorded can be compared.
				const laid = digest([s, def.size, seed]);
				const drawn = digest(caps.filter((c) => !small.some((r) => within(r, ...middle(c)) > 0)).map((c) => [c.over, ...c.at.map((v) => v.toFixed(3))]));
				if (process.env.RECORD_SHORES) recorded[laid] = drawn;
				if (!(laid in recorded)) continue;
				compared++;
				if (recorded[laid] !== drawn) moved.push(`${name} ${s.kind} ${n}`);
			}
		}
		if (process.env.RECORD_SHORES) writeFileSync(new URL('./shore-outlines.json', import.meta.url), `${JSON.stringify(recorded, null, '\t')}\n`);
		expect(pools.size).toBeGreaterThan(0);
		for (const [pool, ground] of pools) expect(ground, pool).toBeLessThan(0.5);
		expect(moved).toEqual([]);
		expect(compared).toBeGreaterThan(40);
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

	it('closes a pit off where it runs out of the room, so the mist outside never shows in it', () => {
		let ends = 0;
		for (const { name, def, input } of rooms) {
			const { width: w, depth: d } = def.size;
			const wanted = [0, 0, 0, 0];
			for (const s of input.shores ?? []) {
				for (const [i, r] of s.area.entries()) {
					const deep = s.depths?.[i];
					if (deep === undefined) continue;
					if (r.z - r.d / 2 <= -d / 2 + 1e-3) wanted[0]! += r.w * deep;
					if (r.x + r.w / 2 >= w / 2 - 1e-3) wanted[1]! += r.d * deep;
					if (r.z + r.d / 2 >= d / 2 - 1e-3) wanted[2]! += r.w * deep;
					if (r.x - r.w / 2 <= -w / 2 + 1e-3) wanted[3]! += r.d * deep;
				}
			}
			if (!wanted.some(Boolean)) continue;
			ends++;
			const { position: at } = finish(prepareGround(input)).laid.banks;
			const got = [0, 0, 0, 0];
			for (let i = 0; i < at.length; i += 9) {
				const [a, b, c] = [0, 3, 6].map((k) => new Vector3(at[i + k], at[i + k + 1], at[i + k + 2])) as [Vector3, Vector3, Vector3];
				// Facing into the room, or it isn't drawn.
				const n = b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5);
				const on = (v: 'x' | 'z', edge: number) => [a, b, c].every((p) => Math.abs(p[v] - edge) < 2e-3);
				if (on('z', -d / 2)) got[0]! += n.z;
				if (on('x', w / 2)) got[1]! -= n.x;
				if (on('z', d / 2)) got[2]! -= n.z;
				if (on('x', -w / 2)) got[3]! += n.x;
			}
			for (const [k, want] of wanted.entries()) expect(got[k], `${name} side ${k}`).toBeCloseTo(want, 1);
		}
		expect(ends).toBeGreaterThan(3);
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
