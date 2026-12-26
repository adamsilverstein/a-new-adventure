import { readFileSync } from 'node:fs';
import { Box3, Color, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../../palette';
import { HOLE_WALL_INSET } from '../ground';
import { BRIDGE_WATER_DEPTH, RIVER, riverKit, TROLL_POSES, WATER_LEVEL } from './index';
import { blossom } from './joinery';

const meshes = (o: Object3D) => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
const positions = (o: Object3D) => meshes(o).map((m) => Array.from(m.geometry.getAttribute('position').array as Float32Array));
const tris = (o: Object3D) => meshes(o).reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
/** Relative luminance of an sRGB hex colour. */
const lum = (hex: number) => {
	const c = new Color(hex);
	return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};
const greenish = (o: Object3D) => {
	let green = 0;
	for (const m of meshes(o)) {
		const c = m.geometry.getAttribute('color');
		for (let i = 0; i < c.count; i++) if (c.getY(i) > c.getX(i) * 1.15 && c.getY(i) > c.getZ(i) * 1.15) green++;
	}
	return green;
};
/** Vertices of `o` matching a predicate on (x, y, z). */
const count = (o: Object3D, f: (x: number, y: number, z: number) => boolean) => {
	let n = 0;
	for (const m of meshes(o)) {
		const p = m.geometry.getAttribute('position');
		for (let i = 0; i < p.count; i++) if (f(p.getX(i), p.getY(i), p.getZ(i))) n++;
	}
	return n;
};

const STATIC: Record<string, () => Object3D> = {
	sandbar: () => riverKit.sandbar({ w: 3, d: 2, seed: 4 }),
	reeds: () => riverKit.reeds({ w: 3, d: 2, seed: 4 }),
	reedsBurnt: () => riverKit.reeds({ w: 3, d: 2, seed: 4, burnt: true }),
	willow: () => riverKit.willow({ seed: 4 }),
	willows: () => riverKit.willows({ w: 6, d: 2, seed: 4 }),
	bridgeBroken: () => riverKit.bridge({ seed: 4 }),
	bridgeMended: () => riverKit.bridge({ seed: 4, condition: 'mended' }),
	bridgeFallen: () => riverKit.bridge({ seed: 4, condition: 'fallen' }),
	deckPlank: () => riverKit.deckPlank({ seed: 4 }),
	weakPlank: () => riverKit.deckPlank({ seed: 4, weak: true }),
	tollPost: () => riverKit.tollPost(),
	cairn: () => riverKit.cairn(),
	trollCairn: () => riverKit.cairn({ troll: true }),
	boat: () => riverKit.boat(),
	capsized: () => riverKit.boat({ capsized: true }),
	boulder: () => riverKit.boulder(),
};

describe('river kit', () => {
	it.each(Object.keys(STATIC))('%s is one mesh, deterministic per seed', (name) => {
		const a = STATIC[name]!();
		expect(meshes(a)).toHaveLength(1);
		expect(positions(a)).toEqual(positions(STATIC[name]!()));
		expect(tris(a)).toBeGreaterThan(0);
		expect(tris(a)).toBeLessThan(4000);
	});

	it('stays out of the first load: nothing outside river/ imports it', () => {
		for (const file of ['../index.ts', '../../index.ts']) {
			expect(readFileSync(new URL(file, import.meta.url), 'utf8')).not.toMatch(/river/);
		}
	});
});

describe('water', () => {
	it('is darker than the floor and the deck by a clear value step, not by hue alone', () => {
		// #143: a gap over water must read as a drop in greyscale. Open water under a third of the floor's and deck's value.
		for (const floor of [PALETTE.grass, PALETTE.path, RIVER.deckTop, RIVER.deck, RIVER.newDeck]) expect(lum(RIVER.deep)).toBeLessThan(lum(floor) / 3);
		expect(lum(RIVER.shallow)).toBeLessThan(lum(PALETTE.grass));
	});

	it('sits below the floor inside an inward lip, nothing above y = 0', () => {
		const w = riverKit.water({ w: 6, d: 3, seed: 2 });
		const box = new Box3().setFromObject(w.group);
		expect(box.max.y).toBeLessThanOrEqual(0.001);
		expect(w.group.getObjectByName('kit:water:surface')!.position.y).toBe(WATER_LEVEL.deep);
		const deep = riverKit.water({ w: 6, d: 3, depth: BRIDGE_WATER_DEPTH });
		expect(new Box3().setFromObject(deep.group).min.y).toBeLessThan(-BRIDGE_WATER_DEPTH);
	});

	it('runs its current along its longer side unless told', () => {
		expect(riverKit.water({ w: 8, d: 3 }).along).toBe('x');
		expect(riverKit.water({ w: 2, d: 8 }).along).toBe('z');
		expect(riverKit.water({ w: 8, d: 3, along: 'z' }).along).toBe('z');
	});

	it('says where its stones stand, so foam can gather round them', () => {
		const ford = riverKit.water({ w: 6, d: 4, shallow: true, seed: 2 });
		expect(ford.stones.length).toBeGreaterThan(3);
		for (const s of ford.stones) expect(Math.abs(s.x) < 3 && Math.abs(s.z) < 2).toBe(true);
		expect(riverKit.water({ w: 6, d: 4 }).stones).toEqual([]);
	});

	it('draws its lip only along the banks it is given, so joined stretches have no wall between them', () => {
		// The lip stands HOLE_WALL_INSET inside the edge, clear of the floor slab's side (#435).
		const lipAt = (o: Object3D, x: number) => count(o, (vx, vy) => Math.abs(Math.abs(vx - x) - HOLE_WALL_INSET) < 0.001 && Math.abs(vx) < Math.abs(x) && vy < WATER_LEVEL.deep - 0.1);
		const all = riverKit.water({ w: 4, d: 2, seed: 3 });
		expect(lipAt(all.group, 2)).toBeGreaterThan(0);
		expect(lipAt(all.group, -2)).toBeGreaterThan(0);
		const open = riverKit.water({ w: 4, d: 2, seed: 3, banks: [{ side: 'w', from: -1, to: 1 }] });
		expect(lipAt(open.group, 2)).toBe(0);
		expect(lipAt(open.group, -2)).toBeGreaterThan(0);
		expect(tris(open.group)).toBeLessThan(tris(all.group));
	});
});

describe('burnt variants', () => {
	it('char reeds, willows and the mill: no green left', () => {
		expect(greenish(riverKit.reeds({ w: 3, d: 2 }))).toBeGreaterThan(0);
		expect(greenish(riverKit.willow())).toBeGreaterThan(0);
		for (const piece of [riverKit.reeds({ w: 3, d: 2, burnt: true }), riverKit.willow({ burnt: true }), riverKit.willows({ w: 6, d: 2, burnt: true }), riverKit.mill({ burnt: true }).group, riverKit.bridge({ burnt: true })]) {
			expect(greenish(piece)).toBe(0);
		}
	});
});

describe('repeated pieces', () => {
	it('stay thrifty: rooms hold several', () => {
		for (const seed of [1, 2, 3, 4, 5]) {
			expect(tris(riverKit.willow({ seed }))).toBeLessThan(1300);
			expect(tris(riverKit.cairn({ seed }))).toBeLessThan(900);
			expect(tris(riverKit.reeds({ w: 2, d: 0.6, seed }))).toBeLessThan(900);
			// The longest bed in a room, and one far past it.
			expect(tris(riverKit.reeds({ w: 1.3, d: 7.3, seed }))).toBeLessThan(3500);
			expect(tris(riverKit.reeds({ w: 8, d: 8, seed }))).toBeLessThan(8500);
		}
	});
});

describe('boat', () => {
	it('keeps its lining above the ground it is drawn up on, and turns over when capsized', () => {
		// The boards amidships, seen from above: nothing of the ground shows through.
		expect(count(riverKit.boat(), (x, y, z) => Math.abs(x) < 0.3 && Math.abs(z) < 1 && y > 0.03 && y < 0.1)).toBeGreaterThan(0);
		const up = new Box3().setFromObject(riverKit.boat());
		const over = new Box3().setFromObject(riverKit.boat({ capsized: true }));
		for (const box of [up, over]) {
			expect(box.max.z - box.min.z).toBeCloseTo(3, 0);
			expect(box.max.y).toBeLessThan(0.6);
		}
	});
});

describe('what the camera sees', () => {
	const ray = new Raycaster();
	const hit = (o: Object3D, x: number, z: number) => {
		o.updateMatrixWorld(true);
		ray.set(new Vector3(x, 5, z), new Vector3(0, -1, 0));
		return ray.intersectObject(o, true)[0]?.point.y ?? null;
	};

	it('has the dark inside of the capsized boat behind its hole, not the ground', () => {
		const wreck = riverKit.boat({ capsized: true });
		for (let x = -0.44; x <= -0.1; x += 0.04) for (let z = 0.03; z < 0.57; z += 0.06) expect(hit(wreck, x, z) ?? -1, `at ${x}, ${z}`).toBeGreaterThan(0);
	});

	it('draws flowers from above', () => {
		const flower = blossom(0.1);
		flower.computeVertexNormals();
		const n = flower.getAttribute('normal');
		for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.5);
	});
});

describe('bridge', () => {
	const gaps = [[-2.5, -1.5]] as const;
	/** Vertices of the deck boards' tops, whose heights vary by a few centimetres. */
	const deckIn = (o: Object3D, z0: number, z1: number) => count(o, (x, y, z) => y > -0.04 && y < 0.002 && Math.abs(x) < 1.6 && z > z0 && z < z1);

	it('leaves its gaps open when broken and boards them when mended', () => {
		expect(deckIn(riverKit.bridge({ gaps, condition: 'broken' }), -2.4, -1.6)).toBe(0);
		expect(deckIn(riverKit.bridge({ gaps, condition: 'mended' }), -2.4, -1.6)).toBeGreaterThan(0);
		expect(deckIn(riverKit.bridge({ gaps, condition: 'broken' }), 1, 2)).toBeGreaterThan(0);
	});

	it('never lays two neighbouring boards at one height, where a skewed pair would flicker', () => {
		const deck = riverKit.deckPlank({ w: 3, d: 1.92, seed: 2 });
		const tops = [0, 1, 2, 3, 4, 5].map((i) => {
			const z = -0.96 + (i + 0.5) * 0.32;
			// The board's own top: its outline corners, short of the nails and splits standing on it.
			const p = meshes(deck)[0]!.geometry.getAttribute('position');
			let top = -1;
			for (let v = 0; v < p.count; v++) if (Math.abs(p.getZ(v) - z) < 0.16 && Math.abs(p.getX(v)) > 1.4) top = Math.max(top, p.getY(v));
			return top;
		});
		for (let i = 1; i < tops.length; i++) expect(Math.abs(tops[i]! - tops[i - 1]!)).toBeGreaterThan(0.005);
	});

	it('keeps only the ends of the deck when fallen', () => {
		const fallen = riverKit.bridge({ condition: 'fallen', d: 12 });
		expect(deckIn(fallen, -4, 4)).toBe(0);
		expect(deckIn(fallen, 4.8, 6)).toBeGreaterThan(0);
	});

	it('turns along x on request', () => {
		const box = new Box3().setFromObject(riverKit.bridge({ along: 'x', d: 12, w: 3 }));
		expect(box.max.x - box.min.x).toBeGreaterThan(11);
		expect(box.max.z - box.min.z).toBeLessThan(5);
	});
});

describe('mill', () => {
	it('gives the wheel its own mesh, turning about an axle across the race', () => {
		const m = riverKit.mill();
		expect(meshes(m.group)).toHaveLength(2);
		expect(meshes(m.wheel)).toHaveLength(1);
		const before = new Box3().setFromObject(m.wheel, true);
		m.wheel.rotation.x = 0.7;
		m.wheel.updateMatrixWorld(true);
		const after = new Box3().setFromObject(m.wheel, true);
		// A wheel spinning about its axle keeps its footprint.
		expect(after.max.y - after.min.y).toBeCloseTo(before.max.y - before.min.y, 0);
	});

	it('keeps to the kit budget at the size the room builds it, whole or burnt', () => {
		for (const burnt of [false, true]) {
			const m = riverKit.mill({ w: 6, d: 6, h: 3.6, seed: 3, burnt });
			const wheel = tris(m.wheel);
			expect(wheel).toBeLessThan(1200);
			expect(tris(m.group) - wheel).toBeLessThan(4000);
		}
	});

	it('leaves the wheel room to turn', () => {
		for (const [w, d, h] of [[5, 4, 3.6], [6, 6, 3.6]] as const) {
			const m = riverKit.mill({ w, d, h });
			const { y, z, x } = m.wheel.position;
			m.wheel.updateMatrixWorld(true);
			const swept = new Box3().setFromObject(m.wheel, true);
			const r = (swept.max.y - swept.min.y) / 2;
			// The axle alone reaches into its bearing.
			const rim = 0.32;
			m.group.remove(m.wheel);
			expect(count(m.group, (vx, vy, vz) => Math.abs(vz - z) < rim && Math.hypot(vx - x, vy - y) < r)).toBe(0);
		}
	});

	it('loses paddles in a fire', () => {
		expect(tris(riverKit.mill({ burnt: true }).wheel)).toBeLessThan(tris(riverKit.mill().wheel));
	});
});

describe('troll', () => {
	it('is about 3 m, seven meshes, the club in its right hand', () => {
		const t = riverKit.troll();
		expect(t.meshes).toBe(7);
		expect(meshes(t.group)).toHaveLength(7);
		const box = new Box3().setFromObject(t.group);
		expect(box.max.y).toBeGreaterThan(2.5);
		expect(box.max.y).toBeLessThan(3.6);
		expect(t.rig.club.parent?.name).toBe('hand');
	});

	it('has every pose, eases from idle and drops the club when it sits', () => {
		const t = riverKit.troll();
		for (const p of TROLL_POSES) t.pose(p);
		t.pose('heave', 0);
		const idleArm = t.rig.armR.rotation.x;
		t.pose('heave', 0.5);
		const half = t.rig.armR.rotation.x;
		t.pose('heave', 1);
		expect(half).toBeLessThan(idleArm);
		expect(t.rig.armR.rotation.x).toBeLessThan(half);
		t.pose('sit');
		expect(t.rig.body.position.y).toBeLessThan(-0.3);
		expect(t.rig.club.parent).toBe(t.group);
		t.pose('idle');
		expect(t.rig.club.parent?.name).toBe('hand');
		expect(t.rig.body.position.y).toBe(0);
	});

	it('raises the club above its head on the heave, the tell that reads without colour', () => {
		const t = riverKit.troll();
		t.pose('heave');
		t.group.updateMatrixWorld(true);
		const club = new Box3().setFromObject(t.rig.club);
		expect(club.max.y).toBeGreaterThan(3);
	});
});

describe("the troll's detail", () => {
	it('stays within a boss budget, with an outline for every mesh, the same every time', () => {
		const t = riverKit.troll();
		expect(tris(t.group)).toBeGreaterThan(5000);
		expect(tris(t.group)).toBeLessThan(8000);
		const outlines = Object.values(t.outlines);
		expect(outlines).toHaveLength(t.meshes);
		expect(outlines.reduce((n, g) => n + (g.index?.count ?? 0) / 3, 0)).toBeLessThan(2500);
		expect(positions(t.group)).toEqual(positions(riverKit.troll().group));
		expect(positions(t.group).flat().every(Number.isFinite)).toBe(true);
	});

	it('stands on the ground, and drops its club on it', () => {
		const t = riverKit.troll();
		expect(Math.abs(new Box3().setFromObject(t.rig.legL).min.y)).toBeLessThan(0.06);
		t.pose('sit');
		t.group.updateMatrixWorld(true);
		expect(new Box3().setFromObject(t.rig.club, true).min.y).toBeGreaterThan(-0.4);
	});
});

describe('reed-caster', () => {
	it('is one mesh with the orb anchor held out in front', () => {
		const c = riverKit.reedCaster();
		expect(meshes(c.group)).toHaveLength(1);
		expect(c.orb.position.z).toBeGreaterThan(0.4);
		expect(c.orb.position.y).toBeGreaterThan(0.9);
		expect(tris(c.group)).toBeLessThan(3000);
		expect(positions(c.group)).toEqual(positions(riverKit.reedCaster().group));
	});
});
