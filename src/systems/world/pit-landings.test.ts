import { describe, expect, it } from 'vitest';
import { inRect, type Rect } from './geometry';
import { PitTracker } from './pits';
import { ROOMS, type RoomDef, type RoomStateDef } from './rooms';

/** The heir's body radius (player/). */
const HEIR = 0.4;
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);

interface Case {
	name: string;
	def: RoomDef;
	gaps: Rect[];
	solids: Rect[];
}

/** Every room state with a pit, whole and with all its planks broken. */
const cases: Case[] = Object.values(ROOMS).flatMap((def) =>
	Object.entries(def.states).flatMap(([id, state]: [string, RoomStateDef]) => {
		const of = (kind: string) => state.blocks.filter((b) => b.kind === kind);
		const solids = state.blocks.filter((b) => SOLID.has(b.kind));
		const whole = { name: `${def.id} ${id}`, def, gaps: of('gap'), solids };
		const broken = { ...whole, name: `${whole.name}, planks broken`, gaps: [...of('gap'), ...of('plank')] };
		return [whole, ...(of('plank').length ? [broken] : [])].filter((c) => c.gaps.length > 0);
	}),
);

const room = (def: RoomDef): Rect => ({ x: 0, z: 0, w: def.size.width, d: def.size.depth });
/** Room for the heir's body, give or take the 5 cm a collider lets it lean in. */
const stands = (c: Case, p: { x: number; z: number }) => inRect(p, room(c.def), HEIR - 0.05) && !c.solids.some((b) => inRect(p, b, -HEIR + 0.05)) && !c.gaps.some((g) => inRect(p, g));

const STEP = 0.1;
const DIRECTIONS = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), z: Math.sin((i * Math.PI) / 4) }));

/** Walk into every pit from all round it with the stick held, and list every spot the pit rule sends the heir to that has no room for them. */
function badLandings(c: Case): string[] {
	const bad = new Set<string>();
	const free = (p: { x: number; z: number }) => inRect(p, room(c.def), HEIR) && !c.solids.some((b) => inRect(p, b, -HEIR));
	for (const g of c.gaps)
		for (let x = g.x - g.w / 2 - 0.7; x <= g.x + g.w / 2 + 0.7; x += 0.5)
			for (let z = g.z - g.d / 2 - 0.7; z <= g.z + g.d / 2 + 0.7; z += 0.5) {
				if (!stands(c, { x, z }) || !free({ x, z })) continue;
				for (const dir of DIRECTIONS) {
					const pits = new PitTracker();
					pits.reset(c.gaps, { x, z }, { room: room(c.def), solids: c.solids });
					let at = { x, z };
					for (let i = 0; i < 40; i++) {
						// Walls stop the heir one axis at a time, as sliding along them does.
						if (free({ x: at.x + dir.x * STEP, z: at.z })) at = { x: at.x + dir.x * STEP, z: at.z };
						if (free({ x: at.x, z: at.z + dir.z * STEP })) at = { x: at.x, z: at.z + dir.z * STEP };
						const to = pits.step({ ...at, y: 0 }, false)?.to;
						if (!to) continue;
						if (!stands(c, to)) {
							bad.add(`${at.x.toFixed(2)},${at.z.toFixed(2)} -> ${to.x.toFixed(2)},${to.z.toFixed(2)}`);
							break;
						}
						at = to;
					}
				}
			}
	return [...bad];
}

describe('landing after a fall, in every room state with a pit (#587)', () => {
	it.each(cases)('$name: walking into a pit always leaves the heir on open floor', (c) => {
		expect(badLandings(c).slice(0, 3)).toEqual([]);
	});

	it.each(cases)('$name: so does being knocked deep into one while the edge holds', (c) => {
		const bad: string[] = [];
		for (const g of c.gaps)
			for (let x = g.x - g.w / 2; x <= g.x + g.w / 2; x += 0.2)
				for (let z = g.z - g.d / 2; z <= g.z + g.d / 2; z += 0.2) {
					if (!inRect({ x, z }, room(c.def), HEIR)) continue;
					const from = c.def.spawn;
					const pits = new PitTracker();
					pits.reset(c.gaps, { x: from.x, z: from.z }, { room: room(c.def), solids: c.solids });
					pits.step({ x, y: 0, z }, false);
					const to = pits.step({ x, y: 0, z }, false)?.to;
					if (to && !stands(c, to)) bad.push(`${x.toFixed(2)},${z.toFixed(2)} -> ${to.x.toFixed(2)},${to.z.toFixed(2)}`);
				}
		expect(bad.slice(0, 3)).toEqual([]);
	});
});

/** Numbers each piece of floor the heir can walk without crossing a gap, on a 10 cm grid. 0 is no floor. */
function floors(c: Case): (p: { x: number; z: number }) => number {
	const { w, d } = room(c.def);
	const nx = Math.round(w * 10);
	const nz = Math.round(d * 10);
	const seen = new Int32Array((nx + 1) * (nz + 1));
	const free = (i: number, j: number) => i >= 0 && j >= 0 && i <= nx && j <= nz && !seen[i * (nz + 1) + j] && stands(c, { x: i / 10 - w / 2, z: j / 10 - d / 2 });
	let n = 0;
	for (let i = 0; i <= nx; i++)
		for (let j = 0; j <= nz; j++) {
			if (!free(i, j)) continue;
			seen[i * (nz + 1) + j] = ++n;
			const queue: [number, number][] = [[i, j]];
			for (let at = queue.pop(); at; at = queue.pop())
				for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
					const [x, y] = [at[0] + di, at[1] + dj];
					if (!free(x, y)) continue;
					seen[x * (nz + 1) + y] = n;
					queue.push([x, y]);
				}
		}
	return (p) => (!inRect(p, room(c.def)) ? 0 : seen[Math.round((p.x + w / 2) * 10) * (nz + 1) + Math.round((p.z + d / 2) * 10)]!);
}

describe('a fall never carries the heir over a gap, in every room state with a pit (#587)', () => {
	it.each(cases)('$name: knocked past the middle, they land on the side they came from', (c) => {
		const floor = floors(c);
		const bad: string[] = [];
		for (const g of c.gaps)
			for (let x = g.x - g.w / 2 - 0.65; x <= g.x + g.w / 2 + 0.7; x += 0.4)
				for (let z = g.z - g.d / 2 - 0.65; z <= g.z + g.d / 2 + 0.7; z += 0.4) {
					const from = { x, y: 0, z };
					if (!floor(from) || c.gaps.some((o) => inRect(from, o, -0.6))) continue;
					for (let a = 0; a < 16; a++)
						for (let far = 0.6; far <= 2.6; far += 0.25) {
							const to = { x: x + Math.cos((a * Math.PI) / 8) * far, y: 0, z: z + Math.sin((a * Math.PI) / 8) * far };
							if (!inRect(to, room(c.def), HEIR) || !c.gaps.some((o) => inRect(to, o, 0.3))) continue;
							const pits = new PitTracker();
							pits.reset(c.gaps, from, { room: room(c.def), solids: c.solids });
							pits.step(to, false);
							pits.step(from, false);
							const land = pits.step(to, false)!.to;
							// 0: the grid rounded a spot at the very edge off the floor. The tests above cover standing.
							if (floor(land) && floor(land) !== floor(from)) bad.push(`from ${x.toFixed(2)},${z.toFixed(2)} at ${to.x.toFixed(2)},${to.z.toFixed(2)} -> ${land.x.toFixed(2)},${land.z.toFixed(2)}`);
						}
				}
		expect(bad.slice(0, 3)).toEqual([]);
	});
});

describe('an heir outside the room (#587)', () => {
	const blind = ROOMS['hunter-blind']!;
	const pits = () => {
		const p = new PitTracker();
		p.reset([], { x: 0, z: 6 }, { room: room(blind), solids: [] });
		return p;
	};

	it('is put back where they last stood inside', () => {
		const p = pits();
		p.step({ x: -9.1, y: 0, z: 5.3 }, false);
		expect(p.step({ x: -12.9, y: 0, z: 5.3 }, false)).toEqual({ kind: 'back', to: { x: -9.1, z: 5.3 } });
		// Even mid-dash: there is nothing out there to dash to.
		expect(p.step({ x: -12.9, y: 0, z: 5.3 }, true)?.kind).toBe('back');
	});

	it('is left alone in a doorway, and far out where the browser tests go for open space', () => {
		expect(pits().step({ x: 0, y: 0, z: 8.3 }, false)).toBeNull();
		expect(pits().step({ x: 200, y: 0, z: 200 }, false)).toBeNull();
	});
});
