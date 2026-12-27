import { describe, expect, it } from 'vitest';
import type { GuardianMemory } from '@core/kingdom';
import type { Arena } from './arena';
import { FALL_BEATS, fallAt, fallKind, fallLasts, fallShot, inShot, lyingAt, planFall, trollFallAt, turnAt, underBody } from './fall';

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
		const still = fallShot('fawn', 'still', { x: 0, z: 0 }, { side: 1, f: south, yawDeg: 0 }, null);
		expect(still).toMatchObject({ pushMs: 0 });
		expect(still.path).toHaveLength(1);
	});

	const forms = ['old-stag', 'fawn', 'troll'] as const;
	/** Its hips and its face once it lies, in its own frame, as views.ts and troll-kit-body.ts pose them. */
	const ENDS = { 'old-stag': [{ x: -1, z: -0.8 }, { x: -1.2, z: 2.1 }], fawn: [{ x: -0.6, z: -0.6 }, { x: -0.7, z: 1.3 }], troll: [{ x: 0, z: 0 }, { x: 0, z: -2.6 }] } as const;
	const EIGHT = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => [deg] as const);

	describe.each(EIGHT)('one that faced %i degrees round from south', (deg) => {
		const a = (deg * Math.PI) / 180;
		const facing = { x: Math.sin(a), z: Math.cos(a) };
		const at = { x: 0.5, z: -1 };
		/** Before it, and to either side. */
		const heirs = [-1.6, -0.8, 0, 0.8, 1.6].map((x) => ({ x: at.x + facing.x * 2.4 + facing.z * x, z: at.z + facing.z * 2.4 - facing.x * x }));

		it.each(forms)('lies with its face to the camera, and the heir whole and clear of it: %s', (form) => {
			for (const heir of heirs) {
				const fall = planFall(form, at, facing, heir, open);
				const { side, f, yawDeg } = fall;
				const y = (yawDeg * Math.PI) / 180;
				const [hips, face] = ENDS[form].map(({ x, z }) => ({ x: at.x + f.z * x * side + f.x * z, z: at.z - f.x * x * side + f.z * z }));
				const near = (p: { x: number; z: number }) => p.x * Math.sin(y) + p.z * Math.cos(y);
				// Nearer than its hips, or in profile: within 25 degrees of side on.
				expect(near(face!) - near(hips!)).toBeGreaterThan(-0.42 * Math.hypot(face!.x - hips!.x, face!.z - hips!.z));
				// From the side it looks to.
				expect((Math.sin(y) * f.z - Math.cos(y) * f.x) * side).toBeGreaterThan(0.1);
				const { across, down } = inShot(form, at, fall, heir, heir);
				expect(Math.abs(across)).toBeLessThan(0.86);
				// Down to their feet.
				expect(down).toBeLessThan(0.93);
				expect(Math.abs(inShot(form, at, fall, heir, face!).across)).toBeLessThan(0.9);
				const mid = lyingAt(form, at, f, side);
				expect(underBody(form, f, heir.x - mid.x, heir.z - mid.z)).toBe(false);
				expect(Math.hypot(heir.x - face!.x, heir.z - face!.z)).toBeGreaterThan(0.8);
				// Beside it or before it, not lost behind it up to the waist.
				if (near(mid) > near(heir)) expect(Math.abs((heir.x - mid.x) * Math.cos(y) - (heir.z - mid.z) * Math.sin(y))).toBeGreaterThan(1);
			}
		});
	});

	it('turns little when its face shows already', () => {
		const { f, yawDeg } = planFall('old-stag', { x: 0, z: 0 }, south, { x: 0.8, z: 2.4 }, open);
		expect(f.z).toBeGreaterThan(0.8);
		expect(Math.abs(yawDeg)).toBeLessThanOrEqual(70);
	});

	it('looks past a tree', () => {
		const at = { x: 0, z: 0 };
		const clear = planFall('old-stag', at, south, null, open);
		const mid = lyingAt('old-stag', at, clear.f, clear.side);
		const a = (clear.yawDeg * Math.PI) / 180;
		const [x, z] = [mid.x + Math.sin(a) * 4, mid.z + Math.cos(a) * 4];
		expect(planFall('old-stag', at, south, null, { ...open, boxes: [{ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5 }] })).not.toEqual(clear);
	});

	it('keeps the troll on its deck, whichever way it faced', () => {
		const deck = { ...open, bounds: { x: 0, z: 0, w: 4.8, d: 12 } };
		for (const [deg] of EIGHT) {
			const a = (deg * Math.PI) / 180;
			const facing = { x: Math.sin(a), z: Math.cos(a) };
			const { f } = planFall('troll', { x: 0, z: 0 }, facing, { x: facing.x * 2.4, z: facing.z * 2.4 }, deck);
			expect(Math.abs(f.x * 2.6), `faced ${deg}`).toBeLessThan(2.1);
		}
	});

	it('turns by the shorter way, and is round as it lands', () => {
		const west = { x: -1, z: 0 };
		expect(turnAt('old-stag', south, west, 0)).toBe(0);
		expect(turnAt('old-stag', south, west, FALL_BEATS.deer.land)).toBeCloseTo(-Math.PI / 2);
		const nearlyNorth = { x: -0.1, z: -1 };
		expect(Math.abs(turnAt('troll', { x: 0.1, z: -1 }, nearlyNorth, 9) - Math.atan2(0.1, -1))).toBeLessThan(0.3);
	});

	it('takes a narrow picture from further off', () => {
		const at = { x: 0, z: 0 };
		const fall = planFall('old-stag', at, south, null, open);
		expect(fallShot('old-stag', 'full', at, fall, null, 4 / 3).distance).toBeCloseTo((fallShot('old-stag', 'full', at, fall, null).distance * 4) / 3);
		expect(fallShot('old-stag', 'full', at, fall, null, 2.16).distance).toBe(fallShot('old-stag', 'full', at, fall, null).distance);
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
