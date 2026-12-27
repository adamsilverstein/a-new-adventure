import { describe, expect, it } from 'vitest';
import type { GuardianMemory } from '@core/kingdom';
import type { Arena } from './arena';
import { FALL_BEATS, fallAt, fallKind, fallLasts, fallShot, fallSide, fallYaw, lyingAt, trollFallAt, underBody } from './fall';

const memory = (slain: number): GuardianMemory => ({
	met: [1], fought: 1, spared: 0, slain, paid: 0, gifted: false, lastOutcome: null, disposition: 'hostile',
	deeds: Array.from({ length: slain }, (_, i) => ({ generation: i + 1, heirName: 'A', outcome: 'slain' as const })),
}) as GuardianMemory;
const open: Arena = { halfWidth: 15, halfDepth: 13, boxes: [], planks: [] };
const south = { x: 0, z: 1 };

describe('how a guardian goes down (#637)', () => {
	it('puts a deer on its side with its head still up, and lays the head down last', () => {
		const { land, down } = FALL_BEATS.deer;
		expect(fallAt(0)).toMatchObject({ kneel: 1, raise: 0, roll: 0, down: 0, light: 1 });
		expect(fallAt(land)).toMatchObject({ raise: 1, down: 0 });
		expect(fallAt(land).roll).toBeCloseTo(1);
		expect(fallAt(down).down).toBe(1);
		expect(fallAt(6)).toEqual(fallAt(60));
	});

	it('tips the troll on to its back, then its arms, then its head', () => {
		const { land, down } = FALL_BEATS.troll;
		expect(trollFallAt(0.4)).toMatchObject({ over: 0, arms: 0, head: 0 });
		expect(trollFallAt(land).over).toBeCloseTo(1);
		expect(trollFallAt(land).arms).toBeLessThan(0.5);
		expect(trollFallAt(land + 0.35)).toMatchObject({ arms: 1 });
		expect(trollFallAt(land + 0.35).head).toBeLessThan(0.2);
		expect(trollFallAt(down)).toMatchObject({ over: 1, arms: 1, head: 1, slump: 0 });
	});

	it('is shown in full once a family, shorter after that, and as one picture with reduced motion', () => {
		expect(fallKind('old-stag', memory(0), false)).toBe('full');
		expect(fallKind('fawn', memory(1), false)).toBe('full');
		expect(fallKind('fawn', memory(2), false)).toBe('short');
		expect(fallKind('old-stag', memory(0), true)).toBe('still');
		// Even the short one stays until the head is down.
		expect(fallLasts('short')).toBeGreaterThan(FALL_BEATS.deer.down * 1000);
		const still = fallShot('fawn', 'still', { x: 0, z: 0 }, south, null, open);
		expect(still).toMatchObject({ pushMs: 0 });
		expect(still.path).toHaveLength(1);
	});

	it('looks from its legs and face, past any tree and past the heir', () => {
		const at = { x: 0, z: 0 };
		const clear = fallYaw('old-stag', at, south, null, open, 7);
		expect(clear).toBeGreaterThan(20);
		const mid = lyingAt('old-stag', at, south);
		const a = (clear * Math.PI) / 180;
		const inTheWay = { x: mid.x + Math.sin(a) * 4, z: mid.z + Math.cos(a) * 4 };
		const tree = { minX: inTheWay.x - 0.5, maxX: inTheWay.x + 0.5, minZ: inTheWay.z - 0.5, maxZ: inTheWay.z + 0.5 };
		expect(fallYaw('old-stag', at, south, null, { ...open, boxes: [tree] }, 7)).not.toBe(clear);
		expect(fallYaw('old-stag', at, south, inTheWay, open, 7)).not.toBe(clear);
	});

	it('goes over away from the heir, whichever way it faced, and is looked at from the heir\'s side', () => {
		const at = { x: 2, z: 3 };
		for (const f of [south, { x: 1, z: 0 }, { x: 0, z: -1 }]) {
			for (const s of [-1, 1]) {
				// Before it, and to one side.
				const heir = { x: at.x + f.x * 2 + f.z * s, z: at.z + f.z * 2 - f.x * s };
				const side = fallSide('old-stag', at, f, heir);
				const mid = lyingAt('old-stag', at, f, side);
				expect(Math.hypot(mid.x - heir.x, mid.z - heir.z)).toBeGreaterThan(2.4);
				expect(fallSide('troll', at, f, heir)).toBe(1);
			}
		}
		expect(fallYaw('old-stag', at, south, null, open, 7, -1)).toBe(-fallYaw('old-stag', at, south, null, open, 7, 1));
	});

	it('keeps the heir and the body in the picture to the end, wherever the heir struck from', () => {
		const at = { x: 0, z: 0 };
		for (const x of [-2, -1.6, -0.8, 0, 0.8, 1.6, 2]) {
			const heir = { x, z: 2.4 };
			const side = fallSide('old-stag', at, south, heir);
			const mid = lyingAt('old-stag', at, south, side);
			const { focus, distance, yawDeg } = fallShot('old-stag', 'full', at, south, heir, open, side).path!.at(-1)!;
			const a = (yawDeg! * Math.PI) / 180;
			/** Across the picture: 1 is its edge, at 16:9. */
			const across = (p: { x: number; z: number }) => {
				const [dx, dz] = [p.x - focus.x, p.z - focus.z];
				const depth = distance - (dx * Math.sin(a) + dz * Math.cos(a));
				return (dx * Math.cos(a) - dz * Math.sin(a)) / (depth * Math.tan((20 * Math.PI) / 180) * (16 / 9));
			};
			expect(Math.abs(across(heir)), `heir ${x} m to one side`).toBeLessThan(0.86);
			expect(Math.abs(across(mid)), `body, heir ${x} m to one side`).toBeLessThan(0.5);
		}
	});

	it('shuts its eyes as its head comes to rest', () => {
		for (const [fall, { land, down }] of [[fallAt, FALL_BEATS.deer], [trollFallAt, FALL_BEATS.troll]] as const) {
			expect(fall(land).lids).toBe(0);
			expect(fall(down).lids).toBeGreaterThan(0.8);
			expect(fall(down + 0.2).lids).toBe(1);
		}
	});

	it('knows the ground under the body, whichever way it faced', () => {
		expect(underBody('old-stag', south, 0, 1.5)).toBe(true);
		expect(underBody('old-stag', south, 1.5, 0)).toBe(false);
		expect(underBody('old-stag', { x: 1, z: 0 }, 1.5, 0)).toBe(true);
		expect(underBody('old-stag', { x: 1, z: 0 }, 0, 1.5)).toBe(false);
	});
});
