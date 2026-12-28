import { Box3, Group, Mesh, type Object3D, Raycaster, Vector3, type MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { findCoplanar } from '../coplanar';
import { kit } from './index';
import { BARREL_KINDS, CRATE_KINDS, POT_KINDS, STASH_HINGE } from './props';

const triangles = (o: Object3D) => {
	let n = 0;
	o.traverse((c) => c instanceof Mesh && (n += c.geometry.getAttribute('position').count / 3));
	return n;
};
const VIEWS = [new Vector3(0, -1, -1), new Vector3(0.6, -1, -1), new Vector3(-0.6, -1, -1)];
const fighting = (o: Object3D) => findCoplanar(o, { views: VIEWS, occlusion: true }).filter((f) => f.cm2 > 5);

/** What a ray straight down at (x, z) lands on, by height. */
const under = (o: Object3D, x: number, z: number) => {
	o.updateMatrixWorld(true);
	return new Raycaster(new Vector3(x, 5, z), new Vector3(0, -1, 0)).intersectObject(o, true)[0]?.point.y ?? null;
};

describe('things to break', () => {
	const builds = { pot: kit.pot, crate: kit.crate, barrel: kit.barrel };
	// Half-width and height of the solid each stands for (world/build.ts).
	const solid = { pot: [0.33, 0.74], crate: [0.425, 0.85], barrel: [0.38, 0.95] } as const;

	const kinds = { pot: POT_KINDS, crate: CRATE_KINDS, barrel: BARREL_KINDS };
	const every = (['pot', 'crate', 'barrel'] as const).flatMap((kind) => Array.from({ length: kinds[kind] }, (_, i) => [kind, i] as const));

	// Every kind shares the plain one's collider, so none may stand outside it; what a kind holds may rise above.
	it.each(every)('keeps %s kind %i inside its collider and budget, near home and far away', (kind, i) => {
		const [half, tall] = solid[kind];
		for (const habitat of [{ region: 'village', wild: 0 }, { region: 'forest', wild: 0.5 }, { region: 'river', wild: 1 }] as const) {
			for (const seed of [i + kinds[kind], i + kinds[kind] * 6]) {
				const at = `${habitat.region} ${seed}`;
				const piece = builds[kind]({ seed, ...habitat });
				const box = new Box3().setFromObject(piece);
				// Grass at the foot may lean out a little further than the piece.
				const slack = habitat.wild ? 0.16 : 0.07;
				expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), at).toBeLessThan(half + slack);
				expect(box.min.y, at).toBeGreaterThan(-0.05);
				expect(box.max.y, at).toBeGreaterThan(tall * 0.6);
				expect(box.max.y, at).toBeLessThan(tall + 0.8);
				// The plain three of each keep the old budget near home; loads and grass are allowed more.
				expect(triangles(piece), at).toBeLessThan(i < 3 && !habitat.wild ? 900 : 1500);
				// Blades of one tuft cross at the root, all one colour, so they can't be seen to fight.
				expect(fighting(piece).filter((f) => f.at[1]! > 0.04), at).toEqual([]);
			}
		}
	});

	it('gives every kind its own outline', () => {
		for (const kind of ['pot', 'crate', 'barrel'] as const) {
			const seen = Array.from({ length: kinds[kind] }, (_, i) => {
				const piece = builds[kind]({ seed: i + kinds[kind] });
				return `${triangles(piece)} ${new Box3().setFromObject(piece).max.y.toFixed(2)}`;
			});
			expect(new Set(seen).size, kind).toBe(kinds[kind]);
		}
	});

	it('makes the same piece from the same seed', () => {
		const box = () => new Box3().setFromObject(kit.pot({ seed: 11, region: 'river', wild: 0.8 }));
		expect(box()).toEqual(box());
	});

	it('keeps the crate and barrel inside the cracks world/ draws on them', () => {
		// The crate's crack is 0.46 m from its middle, the barrel's 0.415 m at half its height.
		for (const seed of [1, 2, 3]) expect(new Box3().setFromObject(kit.crate({ seed })).max.z).toBeLessThan(0.465);
		const barrel = kit.barrel({ seed: 1 });
		barrel.updateMatrixWorld(true);
		const hit = new Raycaster(new Vector3(0, 0.5, 3), new Vector3(0, 0, -1)).intersectObject(barrel, true)[0]!;
		expect(hit.point.z).toBeLessThan(0.41);
	});
});

describe('chests', () => {
	it.each([false, true])('is hollow under its lid (family: %s)', (family) => {
		const { group, lid, open } = kit.chest({ family });
		const h = family ? 0.6 : 0.5;
		expect(lid.position.toArray()).toEqual([0, h, family ? -0.425 : -0.35]);
		expect(under(group, 0, 0.05)).toBeGreaterThan(h);
		open(1);
		expect(lid.rotation.x).toBeCloseTo(-1.9);
		// Open, the floor and what lies on it show, well below the rim.
		for (const x of [-0.3, 0, 0.3]) expect(under(group, x, 0.1)).toBeLessThan(h - 0.15);
		expect(fighting(group)).toEqual([]);
		expect(triangles(group)).toBeLessThan(3000);
	});

	it('draws the lining of a plain lid only while it shows, with a faint warmth of its own (#708)', () => {
		const { lid, open } = kit.chest();
		const lining = lid.getObjectByName('kit:chest:lining') as Mesh;
		expect(lining.visible).toBe(false);
		open(1);
		expect(lining.visible).toBe(true);
		const { emissive, emissiveIntensity } = lining.material as MeshStandardMaterial;
		expect(emissive.r).toBeGreaterThan(emissive.b * 5);
		expect(emissiveIntensity).toBeLessThan(0.5);
		open(0);
		expect(lining.visible).toBe(false);
	});

	it('makes the family chest the richer one', () => {
		expect(triangles(kit.chest({ family: true }).group)).toBeGreaterThan(triangles(kit.chest().group));
	});

	it('shuts the stash with its lid, and leaves room inside for the blade', () => {
		const lid = kit.stashLid();
		const hinge = new Group();
		hinge.position.set(0, STASH_HINGE.y, STASH_HINGE.z);
		hinge.add(lid);
		const both = new Group().add(kit.stashChest(), hinge);
		expect(under(both, 0.2, 0.05)).toBeGreaterThan(STASH_HINGE.y);
		expect(fighting(both)).toEqual([]);
		hinge.rotation.x = -2.3;
		expect(under(both, 0, 0)).toBeLessThan(STASH_HINGE.y - 0.25);
		expect(fighting(both)).toEqual([]);
	});
});

describe('furniture', () => {
	it.each([
		['shelf', () => kit.shelf({ w: 0.6, d: 5, h: 2, seed: 4 }), 3600],
		['shelf along the wall', () => kit.shelf({ w: 4, d: 0.6, h: 2, seed: 2 }), 3600],
		['trough', () => kit.trough({ w: 3, d: 0.8, h: 0.6, seed: 3 }), 1200],
		['garden trough', () => kit.trough({ w: 1, d: 0.5, h: 0.5, seed: 5 }), 1000],
		['bank', () => kit.bank({ seed: 2 }), 1800],
	] as const)('%s keeps to its budget with no faces fighting', (_name, build, cap) => {
		const piece = build();
		expect(triangles(piece)).toBeLessThan(cap);
		expect(fighting(piece)).toEqual([]);
	});

	it('leaves the trough open to its water', () => {
		expect(under(kit.trough({ w: 3, d: 0.8, h: 0.6 }), 0.9, 0)).toBeCloseTo(0.535, 2);
	});
});
