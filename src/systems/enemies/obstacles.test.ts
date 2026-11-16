import { describe, expect, it } from 'vitest';
import type { RoomId } from '@core/types';
import { ROOMS } from '../world/rooms';
import { createBrain, stepBrain } from './ai';
import { BRAMBLE_RADIUS, blocksShot, buildObstacles, clearBramble, inBramble, resolveCircle, stepAround, type Detour, type Obstacles } from './obstacles';

const room = { size: { width: 10, depth: 8 } };
const state = {
	blocks: [
		{ kind: 'wall' as const, x: 0, z: 0, w: 2, d: 2 },
		{ kind: 'gap' as const, x: 3, z: 0, w: 1, d: 8 },
		{ kind: 'water' as const, x: -3, z: 0, w: 2, d: 2 },
		{ kind: 'tree' as const, x: 0, z: 3, w: 1, d: 1 },
	],
};

describe('enemy obstacles', () => {
	const o = buildObstacles(room, state);

	it('keeps circles inside the room', () => {
		expect(resolveCircle(o, 20, -20, 0.5)).toEqual({ x: 4.5, z: -3.5 });
	});

	it('pushes circles out of walls and gaps but not water', () => {
		const out = resolveCircle(o, 1.2, 0, 0.5);
		expect(out.x).toBeCloseTo(1.5);
		const inside = resolveCircle(o, 0.9, 0.1, 0.5);
		expect(inside.x).toBeCloseTo(1.5);
		expect(resolveCircle(o, 2.8, 2, 0.5).x).toBeCloseTo(2);
		expect(resolveCircle(o, -3, 0, 0.5)).toEqual({ x: -3, z: 0 });
	});

	it('forest trees block walking and shots like pillars', () => {
		expect(resolveCircle(o, 0.2, 3, 0.3).x).toBeCloseTo(0.8);
		expect(blocksShot(o, 0, 3)).toBe(true);
	});

	it('walls and room edges stop shots, gaps do not', () => {
		expect(blocksShot(o, 0, 0)).toBe(true);
		expect(blocksShot(o, 3, 0)).toBe(false);
		expect(blocksShot(o, 5.1, 0)).toBe(true);
		expect(blocksShot(o, -4, 3)).toBe(false);
	});

	it('treats trees like pillars: walked round and solid to shots', () => {
		const forest = buildObstacles(room, { blocks: [{ kind: 'tree' as const, x: 0, z: 0, w: 1, d: 1 }] });
		expect(resolveCircle(forest, 0.6, 0, 0.5).x).toBeCloseTo(1);
		expect(blocksShot(forest, 0, 0)).toBe(true);
	});
});

type Step = (o: Obstacles, from: { x: number; z: number }, to: { x: number; z: number }, goal: { x: number; z: number }, r: number, detour: Detour | null) => { x: number; z: number; detour: Detour | null };

/** Chase the heir from `start`, as enemies/ does; true once it winds up a lunge. */
function chase(o: Obstacles, start: { x: number; z: number }, heir: { x: number; z: number }, step: Step = stepAround, seconds = 8): boolean {
	const b = createBrain('rusher', start.x, start.z);
	let detour: Detour | null = null;
	for (let t = 0; t < seconds; t += 1 / 60) {
		const from = { x: b.x, z: b.z };
		const actions = stepBrain(b, 1 / 60, heir);
		if (actions.some((a) => a.type === 'telegraph')) return true;
		const p: ReturnType<Step> = b.state === 'chase' ? step(o, from, b, heir, b.tuning.radius, detour) : { ...resolveCircle(o, b.x, b.z, b.tuning.radius), detour: null };
		detour = p.detour;
		b.x = p.x;
		b.z = p.z;
	}
	return false;
}

function roomObstacles(roomId: RoomId, stateId = 'base'): Obstacles {
	const room = ROOMS[roomId];
	return buildObstacles(room, room.states[stateId]!);
}

const straight: Step = (o, _from, to, _goal, r) => ({ ...resolveCircle(o, to.x, to.z, r), detour: null });

describe('enemies walk round long blocks (#139)', () => {
	it("gets round fallen-oak's trunk to a heir standing right behind it", () => {
		const o = roomObstacles('fallen-oak');
		const start = { x: -1.5, z: 3 };
		const heir = { x: -1.5, z: -3 };
		expect(chase(o, start, heir, straight)).toBe(false);
		expect(chase(o, start, heir)).toBe(true);
	});

	it("gets round the woodcutter camp's fork, away from the end against the wall", () => {
		const o = roomObstacles('woodcutter-camp');
		const start = { x: 2.2, z: -8.5 };
		const heir = { x: -2.2, z: -8.5 };
		expect(chase(o, start, heir, straight)).toBe(false);
		expect(chase(o, start, heir)).toBe(true);
	});

	it('leaves an open step alone', () => {
		const o = buildObstacles(room, state);
		expect(stepAround(o, { x: -4, z: 3 }, { x: -3.9, z: 3 }, { x: -2, z: 3 }, 0.5, null)).toEqual({ x: -3.9, z: 3, detour: null });
	});
});

describe('enemies path round blocks with no open end (#154)', () => {
	const open = { size: { width: 20, depth: 14 } };

	it('gets round a run of touching blocks flush with the room edge at one end', () => {
		// Two walls end to end from the west edge, and a third turning south at the far end: a hook.
		const o = buildObstacles(open, {
			blocks: [
				{ kind: 'wall', x: -7, z: 0, w: 6, d: 1 },
				{ kind: 'wall', x: -1, z: 0, w: 6, d: 1 },
				{ kind: 'wall', x: 1.5, z: -2.5, w: 1, d: 4 },
			],
		});
		const start = { x: -3, z: -2 };
		const heir = { x: -3, z: 3 };
		expect(chase(o, start, heir, straight)).toBe(false);
		expect(chase(o, start, heir)).toBe(true);
	});

	it('gets out of the pocket in ember-hollow collapsed', () => {
		const o = roomObstacles('ember-hollow', 'collapsed');
		expect(chase(o, { x: -6.25, z: 0.25 }, { x: -3.25, z: 6.25 })).toBe(true);
	});

	it('still stops at a gap with no way round', () => {
		const o = buildObstacles(open, { blocks: [{ kind: 'gap', x: 0, z: 0, w: 20, d: 1.5 }] });
		const p = stepAround(o, { x: 0, z: -1.3 }, { x: 0, z: -1.2 }, { x: 0, z: 3 }, 0.5, null);
		expect(p.z).toBeLessThanOrEqual(-1.25);
		expect(p.detour?.path).toEqual([]);
	});

	it('plans the same path again on reused scratch, and gives up at once across a gap (#234)', () => {
		const o = roomObstacles('woodcutter-camp');
		const from = { x: 2.2, z: -8.5 };
		const plan = () => stepAround(o, from, { x: 2.1, z: -8.5 }, { x: -2.2, z: -8.5 }, 0.5, null).detour!.path;
		const first = plan();
		expect(first.length).toBeGreaterThan(0);
		for (let k = 0; k < 5; k++) expect(plan()).toEqual(first);
		const gap = buildObstacles(open, { blocks: [{ kind: 'gap', x: 0, z: 0, w: 20, d: 1.5 }] });
		expect(stepAround(gap, { x: 0, z: -2 }, { x: 0, z: -1.9 }, { x: 0, z: 3 }, 0.5, null).detour?.path).toEqual([]);
	});

	it('plans the same paths as before the scratch reuse (#234)', () => {
		// Expected lengths and FNV-1a hashes of the planned waypoints come from #221's planner (893ee71).
		// The first ten differ when the heap keys are float32: rounding the octile term reorders near-ties.
		const cases: [RoomId, string, number, { x: number; z: number }, { x: number; z: number }, number, string][] = [
			['village', 'base', 0.45, { x: 2.5, z: 1 }, { x: -0.5, z: -5.25 }, 3, 'dd7402b9'],
			['pot-corridor', 'base', 0.45, { x: 2.25, z: -2 }, { x: 9, z: 1.25 }, 29, '28b2dd9f'],
			['cracked-wall', 'base', 0.45, { x: -6.75, z: -2 }, { x: 6.75, z: 2.25 }, 55, '4d592760'],
			['back-alley', 'base', 0.5, { x: 9, z: -2.25 }, { x: -7.5, z: -0.25 }, 63, '1ab18245'],
			['market-street', 'base', 0.5, { x: -6, z: -7.25 }, { x: 5.25, z: 3 }, 56, '9fa450b8'],
			['chapel', 'base', 0.45, { x: 6.5, z: -0.75 }, { x: 0, z: -4.25 }, 9, '9d4cf451'],
			['well-yard', 'base', 0.45, { x: -6.5, z: -2.25 }, { x: 1.75, z: 4.25 }, 24, '5ecceaa'],
			['forest-edge', 'base', 0.45, { x: 3.5, z: -5.75 }, { x: 5.25, z: 4.75 }, 40, '2e85551f'],
			['bramble-path', 'scorched', 0.5, { x: -7.75, z: -4 }, { x: 1, z: 3 }, 4, '465994ab'],
			['ember-hollow', 'base', 0.45, { x: 2.25, z: 5.75 }, { x: -5, z: -1.75 }, 18, 'ae1eb524'],
			['village', 'base', 0.5, { x: 6, z: 6.25 }, { x: 12.5, z: -4.25 }, 40, '3962b7f0'],
			['pot-corridor', 'base', 0.5, { x: -9, z: -1.75 }, { x: 6.5, z: -1.5 }, 9, 'a21fbad6'],
		];
		const hash = (path: { x: number; z: number }[]) => {
			let h = 2166136261;
			for (const c of path.map((p) => `${p.x},${p.z};`).join('')) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
			return h.toString(16);
		};
		// One Obstacles per room state, so a repeated room plans on scratch an earlier case left behind.
		const rooms = new Map<string, Obstacles>();
		for (const [roomId, stateId, r, from, goal, length, expected] of cases) {
			const key = `${roomId}/${stateId}`;
			const o = rooms.get(key) ?? roomObstacles(roomId, stateId);
			rooms.set(key, o);
			const path = stepAround(o, from, { x: from.x + 0.05, z: from.z }, goal, r, null).detour?.path ?? [];
			expect({ roomId, length: path.length, hash: hash(path) }).toEqual({ roomId, length, hash: expected });
		}
	});

	it('reaches every heir it could walk to, in every room state', () => {
		const r = 0.5;
		let seed = 7;
		const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const stalls: string[] = [];
		for (const [id, def] of Object.entries(ROOMS)) {
			for (const [stateId, roomState] of Object.entries(def.states)) {
				if (!roomState) continue;
				const o = buildObstacles(def, roomState);
				const spots = walkable(o, r);
				for (let k = 0, tries = 0; k < 400 && tries < 12; k++) {
					const a = spots[Math.floor(rand() * spots.length)]!;
					const h = spots[Math.floor(rand() * spots.length)]!;
					const d = Math.hypot(a.x - h.x, a.z - h.z);
					// Within aggro, on the same side of any gap.
					if (a.part !== h.part || d < 3 || d > 8.5) continue;
					tries++;
					if (!chase(o, a, h, stepAround, 15)) stalls.push(`${id}/${stateId} (${a.x}, ${a.z}) -> (${h.x}, ${h.z})`);
				}
			}
		}
		expect(stalls).toEqual([]);
		// Real chases in every room state: under a second alone, but past vitest's 5 s on a loaded machine.
	}, 20_000);
});

/** Cell centres a body of radius `r` fits at, labelled by which connected part of the room they're in. */
function walkable(o: Obstacles, r: number): { x: number; z: number; part: number }[] {
	const cell = 0.5;
	const cols = Math.floor((o.halfWidth * 2) / cell);
	const rows = Math.floor((o.halfDepth * 2) / cell);
	const at = (i: number) => ({ x: -o.halfWidth + ((i % cols) + 0.5) * cell, z: -o.halfDepth + (Math.floor(i / cols) + 0.5) * cell });
	const fits = (i: number) => {
		const p = at(i);
		const q = resolveCircle(o, p.x, p.z, r * 1.05);
		return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
	};
	const part = new Int32Array(cols * rows).fill(-1);
	const out: { x: number; z: number; part: number }[] = [];
	let n = 0;
	for (let i = 0; i < part.length; i++) {
		if (part[i] !== -1 || !fits(i)) continue;
		const queue = [i];
		part[i] = n;
		while (queue.length) {
			const k = queue.pop()!;
			out.push({ ...at(k), part: n });
			const kx = k % cols;
			for (const j of [kx > 0 ? k - 1 : -1, kx < cols - 1 ? k + 1 : -1, k - cols, k + cols]) {
				if (j < 0 || j >= part.length || part[j] !== -1) continue;
				if (!fits(j)) {
					part[j] = -2;
					continue;
				}
				part[j] = n;
				queue.push(j);
			}
		}
		n++;
	}
	return out;
}

describe('brambles slow enemies (#147)', () => {
	const props = [
		{ id: 'b1', kind: 'bramble' as const, x: 2, z: 2 },
		{ id: 'b2', kind: 'bramble' as const, x: -2, z: 2 },
		{ id: 'pot', kind: 'pot' as const, x: 0, z: -2 },
	];

	it('takes brambles from the props, skipping ones already broken, and nothing else', () => {
		const o = buildObstacles(room, { blocks: [], props }, ['b2']);
		expect(o.brambles.map((b) => b.id)).toEqual(['b1']);
		expect(inBramble(o, 2, 2 + BRAMBLE_RADIUS, 0.5)).toBe(true);
		expect(inBramble(o, -2, 2, 0.5)).toBe(false);
		expect(inBramble(o, 0, -2, 0.5)).toBe(false);
	});

	it('a bramble broken in play stops slowing, by prop id or combat id', () => {
		const o = buildObstacles(room, { blocks: [], props });
		clearBramble(o, 'room:b1');
		clearBramble(o, 'b2');
		expect(o.brambles).toEqual([]);
	});

	it('rooms without props have no brambles', () => {
		expect(buildObstacles(room, state).brambles).toEqual([]);
	});
});
