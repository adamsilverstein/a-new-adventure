import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { kit } from './index';

const meshes = (o: Object3D) => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
const positions = (o: Object3D) => meshes(o).map((m) => Array.from(m.geometry.getAttribute('position').array as Float32Array));

const footprint = { w: 3, d: 2, h: 2, seed: 4 };
const PIECES: Record<string, () => Object3D> = {
	house: () => kit.house({ w: 8, d: 5, h: 3.5, seed: 4 }),
	stoneWall: () => kit.stoneWall({ w: 6, d: 0.5, h: 3, seed: 4 }),
	column: () => kit.column(footprint),
	platform: () => kit.platform(footprint),
	fence: () => kit.fence(footprint),
	pot: () => kit.pot(),
	crate: () => kit.crate(),
	barrel: () => kit.barrel(),
	bank: () => kit.bank(),
	well: () => kit.well(),
	tent: () => kit.tent(footprint),
	stall: () => kit.stall(footprint),
	slab: () => kit.slab(footprint),
	shelf: () => kit.shelf(footprint),
	trough: () => kit.trough(footprint),
	tree: () => kit.tree(),
	grove: () => kit.grove({ w: 6, d: 2, h: 3, seed: 4 }),
	treeLine: () => kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 4 }),
	bramble: () => kit.bramble(),
	rock: () => kit.rock(footprint),
	rockPile: () => kit.rockPile(footprint),
	stump: () => kit.stump(),
	rottenLog: () => kit.rottenLog(),
	thicket: () => kit.thicket(footprint),
	log: () => kit.log(footprint),
	campfire: () => kit.campfire(footprint),
	woodpile: () => kit.woodpile(footprint),
	standingStone: () => kit.standingStone(footprint),
	outcrop: () => kit.outcrop(footprint),
	planks: () => kit.planks(footprint),
	banks: () => kit.banks(footprint),
	stashChest: () => kit.stashChest(),
	pit: () => kit.pit({ w: 3, d: 2 }),
};

describe('kit', () => {
	it.each(Object.keys(PIECES))('%s is one mesh, deterministic per seed', (name) => {
		const a = PIECES[name]!();
		const b = PIECES[name]!();
		expect(meshes(a)).toHaveLength(1);
		expect(positions(a)).toEqual(positions(b));
		const tris = meshes(a)[0]!.geometry.getAttribute('position').count / 3;
		expect(tris).toBeGreaterThan(0);
		expect(tris).toBeLessThan(4000);
	});

	it('keeps block pieces near their footprint', () => {
		for (const piece of [kit.house({ w: 8, d: 5, h: 3.5 }), kit.stoneWall({ w: 6, d: 0.5, h: 3 }), kit.platform(footprint), kit.thicket(footprint)]) {
			const box = new Box3().setFromObject(piece);
			// Bushes may sink a little into the ground; nothing hangs far below it.
			expect(box.min.y).toBeGreaterThanOrEqual(-0.3);
			expect(box.max.x - box.min.x).toBeLessThan(10);
		}
	});

	it('gives moving parts their own meshes', () => {
		const chest = kit.chest({ family: true });
		expect(meshes(chest.lid)).toHaveLength(1);
		expect(chest.lid.parent).toBe(chest.group);
		const door = kit.door({ w: 2 });
		expect(meshes(door.leaf)).toHaveLength(1);
		expect(meshes(door.frame)).toHaveLength(1);
		const shrine = kit.shrine();
		expect(meshes(shrine.glow)[0]!.castShadow).toBe(false);
	});

	it('samples ground colour in room space, so slabs either side of a pit match', () => {
		const left = kit.ground({ x: -2, z: 0, w: 4, d: 4 }, 'village', 3);
		const whole = kit.ground({ x: 0, z: 0, w: 8, d: 4 }, 'village', 3);
		const colourAt = (m: Mesh, x: number, z: number) => {
			const pos = m.geometry.getAttribute('position');
			const col = m.geometry.getAttribute('color');
			for (let i = 0; i < pos.count; i++) {
				if (Math.abs(pos.getX(i) - x) < 1e-4 && Math.abs(pos.getZ(i) - z) < 1e-4 && pos.getY(i) > -0.01) return [col.getX(i), col.getY(i), col.getZ(i)];
			}
			return null;
		};
		expect(colourAt(left, -4, -2)).toEqual(colourAt(whole, -4, -2));
		expect(left.userData.noCutaway).toBe(true);
	});

	it('scatters nothing inside avoided rects', () => {
		const avoid = [{ x: 0, z: 0, w: 20, d: 20 }];
		const m = kit.scatter({ w: 16, d: 16, avoid });
		expect(m.geometry.getAttribute('position')?.count ?? 0).toBe(0);
	});
});
