import { RIG, rigOffset } from '../../systems/camera/framing';
import { Box3, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { findCoplanar } from '../coplanar';
import { LIGHTING } from '../lighting';
import { DOOR_POST_INSET, STONE_PROUD } from './buildings';
import { HOLE_WALL_INSET } from './ground';
import { addClump, addPineBoughs } from './foliage';
import { kit, Parts, torchFlame, wellWater } from './index';
import { addLandmark, type Landmark, LANDMARK_SPAN } from './landmarks';
import { addSpecies, SPECIES, speciesFor, speciesNamed } from './trees';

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
	signpost: () => kit.signpost({ h: 2.4 }),
	signArm: () => kit.signArm(),
	forestGate: () => kit.forestGate({ w: 2 }),
	plank: () => kit.plank({ w: 2.4 }),
	doorFrame: () => kit.door({ w: 2 }).frame,
	doorLeaf: () => kit.door({ w: 2 }).leaf,
	gateFrame: () => kit.door({ w: 2, low: true }).frame,
	gateLeaf: () => kit.door({ w: 2, low: true }).leaf,
	banner: () => kit.banner(),
	crackedWall: () => kit.crackedWall({ loose: [[-0.85, 1.95, 0.5, 0.3, 0.12]] }),
	wallRemains: () => kit.wallRemains(),
	sealSlab: () => kit.sealSlab({ w: 2.3, h: 2.9 }),
	hurdle: () => kit.platform({ w: 0.6, d: 2.4, h: 1, seed: 4 }),
	thatchedHouse: () => kit.house({ w: 12, d: 4, h: 3.5, seed: 32 }),
	inn: () => kit.neighbour({ kind: 'inn', w: 10, d: 5, h: 3.5, seed: 4 }),
	cottage: () => kit.neighbour({ kind: 'cottage', w: 10, d: 5, h: 3.5, seed: 4 }),
	smithy: () => kit.neighbour({ kind: 'smithy', w: 12, d: 4, h: 3.5, seed: 4 }),
	yardWall: () => kit.yardWall({ w: 14, d: 0.5, h: 3, seed: 4 }),
	yardWallEast: () => kit.yardWall({ w: 0.5, d: 14, h: 3, seed: 5, bare: 'east' }),
	lowYardWall: () => kit.yardWall({ w: 14, d: 0.5, h: 0.6, seed: 4 }),
	cellarWall: () => kit.yardWall({ w: 14, d: 0.5, h: 3, seed: 6, indoor: true }),
	tiledHouse: () => kit.house({ w: 12, d: 4, h: 3.5, seed: 1 }),
	tent: () => kit.tent(footprint),
	stall: () => kit.stall(footprint),
	slab: () => kit.slab(footprint),
	shelf: () => kit.shelf(footprint),
	trough: () => kit.trough(footprint),
	tree: () => kit.tree(),
	grove: () => kit.grove({ w: 6, d: 2, h: 3, seed: 4 }),
	treeLine: () => kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 4 }),
	woods: () => kit.woods({ w: 14, d: 10, h: 3, seed: 4 }),
	burntWoods: () => kit.woods({ w: 14, d: 10, h: 3, seed: 4, burnt: true }),
	bramble: () => kit.bramble(),
	doorstepFlowers: () => kit.doorstepFlowers(),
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
	ruinWall: () => kit.ruinWall({ w: 0.6, d: 5.5, h: 0.9, seed: 4 }),
	debris: () => kit.debris({ w: 1, d: 1.2, h: 0.5, seed: 4 }),
	spoil: () => kit.spoil({ w: 1.2, d: 0.9, h: 0.5, seed: 4 }),
	fallenStone: () => kit.fallenStone({ w: 1, d: 0.7, h: 0.5, seed: 4 }),
	stoneStub: () => kit.fallenStone({ w: 0.8, d: 0.8, h: 0.6, seed: 4 }),
	stackedSlabs: () => kit.fallenStone({ w: 1.2, d: 0.8, h: 0.7, seed: 4 }),
	marker: () => kit.marker({ w: 0.6, d: 0.6, h: 0.3, seed: 4 }),
	bankStones: () => kit.bankStones({ w: 1.6, d: 1.2, h: 0.5, seed: 4 }),
	earthBank: () => kit.earthBank({ w: 11, d: 3, h: 1.4, seed: 4 }),
	parapetStub: () => kit.parapetStub({ w: 0.7, d: 0.6, h: 0.4, seed: 4 }),
	brokenFlags: () => kit.brokenFlags({ w: 1.2, d: 0.5, h: 0.3, seed: 4 }),
	menhir: () => kit.menhir({ w: 0.8, d: 0.8, h: 2.4, seed: 4 }),
	planks: () => kit.planks(footprint),
	banks: () => kit.banks(footprint),
	stashChest: () => kit.stashChest(),
	stashLid: () => kit.stashLid(),
	flagpole: () => kit.flagpole(),
	billets: () => kit.billets(),
	mallet: () => kit.mallet(),
	pit: () => kit.pit({ w: 3, d: 2 }),
	torch: () => kit.torch(),
	cinders: () => kit.cinders({ at: [[-1, 0.5], [1, 1]] }),
	toadstool: () => kit.toadstool({ w: 0.7, d: 0.7, h: 0.5, seed: 4 }),
	giantToadstool: () => kit.toadstool({ w: 1.1, d: 1.1, h: 1.2, seed: 5 }),
	burntToadstool: () => kit.toadstool({ w: 0.5, d: 0.5, h: 0.15, seed: 4, burnt: true }),
	burntTent: () => kit.burntTent({ w: 2.2, d: 1.8, h: 0.3, seed: 4 }),
	rootBall: () => kit.rootBall({ w: 1.8, d: 1.6, h: 1.2, seed: 4 }),
	fallenCrown: () => kit.fallenCrown({ w: 1.4, d: 1.2, h: 0.7, seed: 4 }),
	greatTrunk: () => kit.log({ w: 10, d: 1, h: 0.9, seed: 4 }),
};

const triangles = (o: Object3D) => meshes(o).reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);

describe('kit', () => {
	it.each(Object.keys(PIECES))('%s is one mesh, deterministic per seed', (name) => {
		// The stork's nest fades without the cottage under it.
		const apart = name === 'cottage' ? ['kit:stork'] : [];
		const a = PIECES[name]!();
		const b = PIECES[name]!();
		expect(meshes(a).slice(1).map((m) => m.name)).toEqual(apart);
		expect(positions(a)).toEqual(positions(b));
		const tris = meshes(a)[0]!.geometry.getAttribute('position').count / 3;
		expect(tris).toBeGreaterThan(0);
		expect(tris).toBeLessThan(4000);
	});

	it('keeps block pieces near their footprint', () => {
		// Each piece fills the block it stands for: overhangs (eaves, crowns, moss) stay within
		// 0.6 m a side, nothing hangs more than 0.35 m below the floor, and it rises at most `tall` x h.
		const f = { w: 3, d: 2, h: 2, seed: 4 };
		const cases: [string, Object3D, typeof f, number][] = [
			['house', kit.house({ ...f, w: 8, d: 5, h: 3.5 }), { ...f, w: 8, d: 5, h: 3.5 }, 2],
			['stoneWall', kit.stoneWall({ ...f, w: 6, d: 0.5, h: 3 }), { ...f, w: 6, d: 0.5, h: 3 }, 1.1],
			['column', kit.column(f), f, 1.05],
			['platform', kit.platform(f), f, 1.05],
			['fence', kit.fence(f), f, 1.1],
			['tent', kit.tent(f), f, 1.15],
			['stall', kit.stall(f), f, 1.4],
			['slab', kit.slab(f), f, 1.05],
			['shelf', kit.shelf(f), f, 1.05],
			['trough', kit.trough(f), f, 1.05],
			['thicket', kit.thicket(f), f, 1.2],
			['rockPile', kit.rockPile(f), f, 1.1],
			['outcrop', kit.outcrop(f), f, 1.1],
			['standingStone', kit.standingStone(f), f, 1.3],
			['planks', kit.planks(f), f, 1.05],
			['grove', kit.grove(f), f, 1.6],
			['log', kit.log(f), f, 1.2],
			['woodpile', kit.woodpile(f), f, 1.05],
			['campfire', kit.campfire(f), f, 1.05],
			// Crowns over a 0.5 m boundary wall spread a tree's width: give it the crown, not the wall.
			['treeLine', kit.treeLine({ ...f, w: 8, d: 0.5, h: 3 }), { ...f, w: 8, d: 1.8, h: 3 }, 1.7],
			['rock', kit.rock(f), f, 1.1],
			['rootBall', kit.rootBall({ ...f, w: 1.8, d: 1.6, h: 1.2 }), { ...f, w: 1.8, d: 1.6, h: 1.2 }, 1.3],
			['fallenCrown', kit.fallenCrown({ ...f, w: 1.4, d: 1.2, h: 0.7 }), { ...f, w: 1.4, d: 1.2, h: 0.7 }, 1.4],
		];
		for (const [name, piece, fp, tall] of cases) {
			const box = new Box3().setFromObject(piece);
			expect.soft(box.max.x - box.min.x, `${name} width`).toBeLessThanOrEqual(fp.w + 1.2);
			expect.soft(box.max.z - box.min.z, `${name} depth`).toBeLessThanOrEqual(fp.d + 1.2);
			expect.soft(box.min.y, `${name} bottom`).toBeGreaterThanOrEqual(-0.35);
			expect.soft(box.max.y, `${name} top`).toBeLessThanOrEqual(fp.h * tall);
		}
	});

	it('keeps every standing stone as stout as its block, so nobody bumps into the air beside one', () => {
		for (let seed = 1; seed <= 24; seed++) {
			const pos = meshes(kit.menhir({ w: 0.8, d: 0.8, h: 2.8, seed }))[0]!.geometry.getAttribute('position');
			// Where the stone's triangles cross chest height.
			const xs: number[] = [];
			const zs: number[] = [];
			for (let i = 0; i < pos.count; i++) {
				const j = i % 3 === 2 ? i - 2 : i + 1;
				const [y0, y1] = [pos.getY(i) - 1.2, pos.getY(j) - 1.2];
				if (y0 * y1 >= 0) continue;
				xs.push(pos.getX(i) + ((pos.getX(j) - pos.getX(i)) * y0) / (y0 - y1));
				zs.push(pos.getZ(i) + ((pos.getZ(j) - pos.getZ(i)) * y0) / (y0 - y1));
			}
			for (const [axis, all] of [['wide', xs], ['deep', zs]] as const) expect.soft((Math.max(...all) - Math.min(...all)) / 0.8, `seed ${seed}, ${axis}`).toBeGreaterThan(0.75);
		}
	});

	it('gives neighbouring stones, markers and columns more than one shape', () => {
		const shapes = (build: (seed: number) => Object3D) => new Set(Array.from({ length: 16 }, (_, seed) => triangles(build(seed + 1)))).size;
		expect(shapes((seed) => kit.menhir({ w: 0.8, d: 0.8, h: 2.8, seed }))).toBeGreaterThan(3);
		expect(shapes((seed) => kit.marker({ w: 0.6, d: 0.6, h: 0.3, seed }))).toBeGreaterThan(2);
		expect(shapes((seed) => kit.column({ w: 1, d: 1, h: 3, seed }))).toBe(4);
		// A pair either side of a door match.
		expect(shapes((seed) => kit.column({ w: 0.6, d: 1.2, h: 1.2, seed, paired: true }))).toBe(1);
	});

	it('fills the block it stands for, neither short of it nor spilling over', () => {
		// What is drawn has to match the block's own edges, whether it stops the heir or, burnt, is stepped over.
		const cases: [string, (seed: number) => Object3D, { w: number; d: number }][] = [
			['toadstool', (seed) => kit.toadstool({ w: 0.7, d: 0.7, h: 0.5, seed }), { w: 0.7, d: 0.7 }],
			['giant toadstool', (seed) => kit.toadstool({ w: 1.1, d: 1.1, h: 1.2, seed }), { w: 1.1, d: 1.1 }],
			['burnt toadstool', (seed) => kit.toadstool({ w: 0.5, d: 0.5, h: 0.15, seed, burnt: true }), { w: 0.5, d: 0.5 }],
			['burnt tent', (seed) => kit.burntTent({ w: 2.2, d: 1.8, h: 0.3, seed }), { w: 2.2, d: 1.8 }],
		];
		for (const [name, make, f] of cases) {
			for (const seed of [1, 2, 3, 4, 5, 6]) {
				const size = new Box3().setFromObject(make(seed)).getSize(new Vector3());
				for (const [axis, got, want] of [['width', size.x, f.w], ['depth', size.z, f.d]] as const) {
					expect.soft(got / want, `${name} ${seed} ${axis}`).toBeGreaterThan(0.88);
					expect.soft(got / want, `${name} ${seed} ${axis}`).toBeLessThan(1.25);
				}
			}
		}
	});

	it('keeps burnt toadstools low, since the heir walks over their 0.15 m blocks', () => {
		for (let seed = 1; seed <= 24; seed++) {
			const { max } = new Box3().setFromObject(kit.toadstool({ w: 0.5, d: 0.5, h: 0.15, seed, burnt: true }));
			expect(max.y, `seed ${seed}`).toBeLessThanOrEqual(0.2);
			// Still a cap and a stub, not a stain.
			expect(max.y, `seed ${seed}`).toBeGreaterThan(0.1);
		}
	});

	it('keeps a torch cheap, since every indoor door has two', () => {
		for (const seed of [1, 2, 3]) expect(triangles(kit.torch({ seed })) + torchFlame().getAttribute('position').count / 3).toBeLessThanOrEqual(700);
	});

	it('keeps the sun off the floor inside a house, which shows when the house fades', () => {
		const { azimuth, elevation } = LIGHTING.village.sun;
		const toSun = new Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
		for (const f of [{ w: 10, d: 5, h: 3.5, seed: 4 }, { w: 12, d: 4, h: 3.5, seed: 32 }, { w: 4, d: 8, h: 3.5, seed: 1 }]) {
			const house = kit.house(f);
			house.updateMatrixWorld(true);
			const ray = new Raycaster();
			let lit = 0;
			// Just above the floor, since the shadow bias hides a caster lying on it. Near the walls the sun can slip in under the footing.
			for (let x = 0.8 - f.w / 2; x <= f.w / 2 - 0.8; x += 0.25) for (let z = 0.8 - f.d / 2; z <= f.d / 2 - 0.8; z += 0.25) {
				ray.set(new Vector3(x, 0.05, z), toSun);
				// Shadows are drawn from the faces turned away from the sun: the ones a ray towards it meets from the front.
				if (!ray.intersectObject(house).length) lit++;
			}
			expect(lit, `${f.w} by ${f.d}`).toBe(0);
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

	it('stands door posts and hole walls clear of the planes they would share (#435)', () => {
		// A post's inner face on the wall's end, or a pit wall on the floor slab's side, flickers as the camera moves.
		const w = 2;
		// At the posts' tops: their stone feet are wider, and the braces up to the lintel lean into the opening.
		const frame = positions(kit.door({ w }).frame)[0]!;
		const xs = frame.filter((_, i) => i % 3 === 0 && Math.abs(frame[i + 1]! - 2.6) < 1e-4).map(Math.abs);
		expect(Math.min(...xs)).toBeCloseTo(w / 2 - DOOR_POST_INSET, 5);
		expect(DOOR_POST_INSET).toBeGreaterThanOrEqual(0.02);
		expect(HOLE_WALL_INSET).toBeGreaterThanOrEqual(0.01);
	});

	it.each([[3, 2, 2.5, 1], [19, 1.5, 2.5, 7], [2, 12, 2.5, 3], [3, 2, 0.8, 5]])('walls a %d x %d m pit %d m deep on every side, dark at the bottom (seed %d)', (w, d, depth, seed) => {
		const mesh = meshes(kit.pit({ w, d, depth, seed }))[0]!;
		const pos = mesh.geometry.getAttribute('position');
		const col = mesh.geometry.getAttribute('color');
		const hw = w / 2 - HOLE_WALL_INSET;
		const hd = d / 2 - HOLE_WALL_INSET;
		const lip = { west: 0, east: 0, north: 0, south: 0 };
		let highest = -Infinity;
		let astray = 0;
		let furthest = 0;
		let outside = 0;
		let palest = 0;
		for (let i = 0; i < pos.count; i++) {
			const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
			// How far in from each wall's plane.
			const from = { west: x + hw, east: hw - x, north: z + hd, south: hd - z };
			highest = Math.max(highest, y);
			// The floor reaches under the walls.
			if (y > -depth + 1e-4) {
				outside = Math.min(outside, ...Object.values(from));
				furthest = Math.max(furthest, Math.min(...Object.values(from)));
			} else palest = Math.max(palest, col.getX(i), col.getY(i), col.getZ(i));
			if (y < -1e-4) continue;
			const on = (Object.keys(from) as (keyof typeof from)[]).filter((side) => Math.abs(from[side]) < 1e-4);
			if (on.length === 0) astray++;
			// A corner belongs to two walls, so only the points between corners say a wall is there.
			if (on.length === 1) lip[on[0]!]++;
		}
		expect(highest, 'nothing above the lip').toBeLessThan(1e-4);
		expect(astray, 'lip points off every wall').toBe(0);
		for (const [side, points] of Object.entries(lip)) expect(points, `${side} wall`).toBeGreaterThan(0);
		expect(outside, 'past the hole').toBeGreaterThan(-1e-4);
		expect(furthest, 'reach into the hole').toBeLessThan(0.2);
		expect(palest, 'bottom').toBeLessThan(0.01);
	});

	it.each([...Object.keys(PIECES), 'chest', 'familyChest'])('%s has no faces sharing a plane in the camera\'s view (#442)', (name) => {
		const piece = name === 'chest' ? kit.chest().group : name === 'familyChest' ? kit.chest({ family: true }).group : PIECES[name]!();
		// The game camera's heading, and turned towards either edge of the screen.
		const views = [new Vector3(0, -1, -1), new Vector3(0.6, -1, -1), new Vector3(-0.6, -1, -1)];
		const found = findCoplanar(piece, { views, occlusion: true });
		// A well's roof boards and a deck's skewed planks meet in slivers of a few cm², too small to see.
		expect(found.filter((f) => f.cm2 > 20)).toEqual([]);
	});

	it('cuts the seal\'s letters, and lays loose stones by a rock, on planes of their own', () => {
		const views = [new Vector3(0, -1, -1), new Vector3(0.6, -1, -1), new Vector3(-0.6, -1, -1)];
		for (const seed of [1, 2, 3, 4]) expect(findCoplanar(kit.sealStone({ seed }).group, { views, occlusion: true }), `seal ${seed}`).toEqual([]);
		// A stone beside the river seal's aisle, where a pebble's side lay along the rock's.
		expect(findCoplanar(kit.rockPile({ w: 0.6, d: 0.6, h: 0.3, seed: 3784781714 }, 'village'), { views, occlusion: true })).toEqual([]);
	});

	it('keeps long stone walls\' proud stones set into the wall, none on another\'s plane (#442 review)', () => {
		const thick = 0.5;
		const views = [new Vector3(0, -1, -1), new Vector3(0, -1, 1)];
		for (const seed of [1, 4, 9, 23]) {
			const wall = kit.stoneWall({ w: 24, d: thick, h: 3, seed });
			// Below the ivy, which hangs from 70% of the height: only the mortar and stones.
			const p = positions(wall)[0]!;
			let front = 0;
			for (let i = 0; i < p.length; i += 3) if (p[i + 1]! < 1.2) front = Math.max(front, Math.abs(p[i + 2]!));
			expect(front - thick / 2, `seed ${seed}`).toBeLessThanOrEqual(STONE_PROUD + 1e-6);
			expect(findCoplanar(wall, { views }).filter((f) => f.cm2 > 1), `seed ${seed}`).toEqual([]);
		}
	});

	it('gives the village walls their own tops and faces, none standing further into the room than ivy did', () => {
		const shapes = new Set<string>();
		for (let seed = 1; seed <= 12; seed++) {
			for (const f of [{ w: 24, d: 0.5, h: 3 }, { w: 0.5, d: 12, h: 3, bare: 'east' as const }, { w: 0.5, d: 12, h: 3, bare: 'west' as const }, { w: 24, d: 0.5, h: 0.6 }]) {
				const wall = kit.yardWall({ ...f, seed });
				const { min, max } = new Box3().setFromObject(wall);
				const across = f.w > f.d ? [min.z, max.z] : [min.x, max.x];
				expect.soft(Math.max(...across.map(Math.abs)), `seed ${seed}`).toBeLessThan(0.25 + 0.42);
				expect.soft(triangles(wall) / Math.max(f.w, f.d), `seed ${seed}: triangles a metre`).toBeLessThan(300);
				if (f.w === 24 && f.h === 3) {
					// The highest point over each half metre: the wall's outline against the sky.
					const p = positions(wall)[0]!;
					const top = new Array<number>(48).fill(0);
					for (let i = 0; i < p.length; i += 3) {
						const k = Math.min(47, Math.max(0, Math.floor((p[i]! + 12) * 2)));
						top[k] = Math.max(top[k]!, p[i + 1]!);
					}
					expect.soft(Math.max(...top) - Math.min(...top.filter((y) => y > 0)), `seed ${seed}: outline`).toBeGreaterThan(0.6);
					shapes.add(top.map((y) => y.toFixed(1)).join());
				}
			}
		}
		expect(shapes.size).toBe(12);
	});

	it('leaves decks and cores out of a faded neighbour, and every other piece as it was', () => {
		for (const kind of ['inn', 'cottage', 'smithy'] as const) {
			const mesh = meshes(kit.neighbour({ kind, w: 11, d: 5, h: 3.5, seed: 4 }))[0]!;
			const colour = mesh.geometry.getAttribute('color');
			expect(colour.itemSize, kind).toBe(4);
			expect(colour.count, kind).toBe(mesh.geometry.getAttribute('position').count);
			const kept = new Set(Array.from({ length: colour.count }, (_, i) => colour.getW(i)));
			expect([...kept].sort(), kind).toEqual([0, 1]);
		}
		// Opacity per vertex is a second shader, so only pieces that need it carry it.
		for (const piece of [kit.house({ w: 9, d: 6, h: 3.2, seed: 4 }), kit.yardWall({ w: 14, d: 0.5, h: 3, seed: 4 })]) expect(meshes(piece)[0]!.geometry.getAttribute('color').itemSize).toBe(3);
	});

	it('keeps the family\'s door and windows where they are while the house is mended (#700)', () => {
		const f = { w: 9, d: 6, h: 3.2, seed: 4 };
		const done = kit.house(f, 3);
		for (const step of [0, 1, 2] as const) expect(kit.house(f, step).userData.lights).toEqual(done.userData.lights);
	});

	it('dims the heir behind a neighbour less than behind the family\'s house', () => {
		const { x, y, z } = rigOffset(RIG);
		/** How much of the heir's contrast is left, for a heir standing just behind the block, averaged along it. */
		const left = (piece: Object3D, w: number, d: number) => {
			piece.updateMatrixWorld(true);
			const ray = new Raycaster();
			const seen: number[] = [];
			for (let at = -w / 2 + 0.5; at <= w / 2 - 0.5; at += 0.5) for (let up = 0.2; up < 1.8; up += 0.3) {
				const heir = new Vector3(at, up, -d / 2 - 1);
				const eye = new Vector3(at + x, y, heir.z + z);
				ray.set(eye, heir.clone().sub(eye).normalize());
				ray.far = heir.distanceTo(eye);
				seen.push(ray.intersectObject(piece).reduce((k, { object, face }) => {
					const colour = (object as Mesh).geometry.getAttribute('color');
					return k * (1 - 0.22 * (colour.itemSize === 4 ? colour.getW(face!.a) : 1));
				}, 1));
			}
			return seen.reduce((a, b) => a + b, 0) / seen.length;
		};
		for (const [kind, w, d] of [['smithy', 12, 4], ['cottage', 10, 5], ['inn', 10, 5]] as const) for (const seed of [1, 2, 3]) {
			const f = { w, d, h: 3.5, seed };
			expect.soft(left(kit.neighbour({ kind, ...f }), w, d), `${kind} ${seed}`).toBeGreaterThan(left(kit.house(f), w, d));
		}
	});

	it('keeps the neighbours within their blocks\' eaves', () => {
		for (const kind of ['inn', 'cottage', 'smithy'] as const) for (const seed of [1, 2, 3]) {
			const f = { w: 11, d: 5, h: 3.5, seed };
			const { min, max } = new Box3().setFromObject(kit.neighbour({ kind, ...f }));
			for (const [got, size] of [[-min.x, f.w], [max.x, f.w], [-min.z, f.d], [max.z, f.d]] as const) expect.soft(got - size / 2, `${kind} ${seed}`).toBeLessThan(0.95);
		}
	});

	it('leaves a boundary wall\'s far side bare without changing its shape', () => {
		const f = { w: 0.5, d: 12, h: 3, seed: 4 };
		/** Stone faces standing proud of the wall on one side, below the capstones. */
		const proud = (o: Object3D, side: number) => {
			const p = positions(o)[0]!;
			let n = 0;
			for (let i = 0; i < p.length; i += 3) if (p[i]! * side > 0.26 && p[i + 1]! < 1.2) n++;
			return n;
		};
		for (const [bare, east, west] of [['east', false, true], ['west', true, false], [undefined, true, true]] as const) {
			const wall = kit.stoneWall({ ...f, bare });
			expect(proud(wall, 1) > 0, `${bare} bare: east`).toBe(east);
			expect(proud(wall, -1) > 0, `${bare} bare: west`).toBe(west);
			expect(new Box3().setFromObject(wall).max.y).toBeGreaterThan(3);
		}
	});

	it('fills a well with water that faces up all over', () => {
		const g = wellWater({ r: 1 });
		const n = g.getAttribute('normal');
		const p = g.getAttribute('position');
		let area = 0;
		for (let i = 0; i < p.count; i += 3) {
			expect(n.getY(i)).toBeGreaterThan(0.8);
			area += ((p.getZ(i + 1) - p.getZ(i)) * (p.getX(i + 2) - p.getX(i)) - (p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i))) / 2;
		}
		// A 14-sided pool of radius 0.8, with no gaps or overlaps.
		expect(area).toBeCloseTo(7 * Math.sin(Math.PI / 7) * 0.64, 2);
	});

	it('keeps decks and steps level where the heir stands', () => {
		for (const [name, piece, h] of [['slab', kit.slab({ w: 6, d: 2, h: 0.3 }), 0.3], ['platform', kit.platform({ w: 3, d: 2, h: 0.6 }), 0.6]] as const) {
			const ys = positions(piece)[0]!.filter((_, i) => i % 3 === 1);
			// Moss and nail heads stand a little higher.
			expect(Math.max(...ys), name).toBeLessThan(h + 0.07);
			expect(ys.filter((y) => Math.abs(y - h) < 0.03).length, name).toBeGreaterThan(30);
		}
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

describe('plants', () => {
	const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

	it.each([
		['leafy tree', 900, (seed: number) => kit.tree({ seed })],
		['pine', 400, (seed: number) => kit.tree({ seed, pine: true })],
		['bramble', 450, (seed: number) => kit.bramble({ seed })],
		// A forest room has about 80 m of these.
		['tree line, per metre', 300, (seed: number) => kit.treeLine({ w: 10, d: 0.5, h: 3, seed })],
		['wild tree line, per metre', 300, (seed: number) => kit.treeLine({ w: 10, d: 0.5, h: 3, seed, wild: 0.6 })],
		['hedge, per metre', 90, (seed: number) => kit.treeLine({ w: 10, d: 0.5, h: 0.6, seed })],
		['wild hedge, per metre', 90, (seed: number) => kit.treeLine({ w: 10, d: 0.5, h: 0.6, seed, wild: 0.6 })],
	] as const)('%s stays under %i triangles', (name, most, make) => {
		for (const seed of seeds) expect(triangles(make(seed)) / (name.includes('per metre') ? 10 : 1), `seed ${seed}`).toBeLessThanOrEqual(most);
	});

	it.each([
		// A little under what each has now, so one that lost its leaves falls short.
		['leafy tree', 700, (seed: number) => kit.tree({ seed })],
		['pine', 260, (seed: number) => kit.tree({ seed, pine: true })],
		['bramble', 360, (seed: number) => kit.bramble({ seed })],
		['thicket', 340, (seed: number) => kit.thicket({ w: 3, d: 2, h: 1.6, seed })],
		['grove', 1150, (seed: number) => kit.grove({ w: 6, d: 2, h: 3, seed })],
	] as const)('%s has at least %i triangles', (_name, least, make) => {
		for (const seed of seeds) expect(triangles(make(seed)), `seed ${seed}`).toBeGreaterThanOrEqual(least);
	});

	it('winds leaves to face out, since only their fronts are drawn', () => {
		/** Triangles of a plant at the origin: which way each faces, and where from. */
		const faces = (add: (p: Parts) => void) => {
			const p = new Parts(3);
			add(p);
			const g = p.build('leaves').geometry;
			const [pos, n] = [g.getAttribute('position'), g.getAttribute('normal')];
			return Array.from({ length: pos.count / 3 }, (_, t) => {
				const at = new Vector3();
				for (const v of [0, 1, 2]) at.add(new Vector3().fromBufferAttribute(pos, t * 3 + v));
				return { at: at.divideScalar(3), n: new Vector3().fromBufferAttribute(n, t * 3) };
			});
		};
		const look = { size: [1, 1, 1] as [number, number, number], core: 0, low: 0, high: 0 };
		const clump = faces((p) => addClump(p, [0, 0, 0], look));
		// The core is a closed 20-sided lump; the leaves shingle over it, tips lifting off.
		expect(clump.length).toBeGreaterThan(50);
		for (const { at, n } of clump) expect(n.dot(at.normalize())).toBeGreaterThan(0);
		const pine = faces((p) => addPineBoughs(p, 0, 0, 1, 0, 2, 3));
		expect(pine.length).toBeGreaterThan(50);
		// Boughs droop off the trunk: what shows from above and from the side, never the underside alone.
		expect(pine.filter(({ n }) => n.y > 0).length / pine.length).toBeGreaterThan(0.9);
	});

	it('shows a bramble\'s thorns in the shade: red points far lighter than its leaves (#665)', () => {
		for (const seed of seeds) {
			const colour = meshes(kit.bramble({ seed }))[0]!.geometry.getAttribute('color');
			const light = (i: number) => 0.2126 * colour.getX(i) + 0.7152 * colour.getY(i) + 0.0722 * colour.getZ(i);
			const all = Array.from({ length: colour.count }, (_, i) => i);
			// Red over green by half or more: canes, thorns and berries. The rest is leaf.
			const thorny = all.filter((i) => colour.getX(i) > 1.4 * colour.getY(i));
			const leafy = all.filter((i) => colour.getY(i) >= colour.getX(i));
			const mean = (of: number[]) => of.reduce((sum, i) => sum + light(i), 0) / of.length;
			expect(thorny.length / all.length, `seed ${seed}`).toBeGreaterThan(0.3);
			expect(mean(thorny) / mean(leafy), `seed ${seed}`).toBeGreaterThan(2);
		}
	});

	it('keeps a bramble too small for the camera cutaway to fade', () => {
		// Cutaway skips anything under 0.75 m: a hedge row must stay solid while the heir stands behind it.
		for (const seed of seeds) {
			const g = meshes(kit.bramble({ seed }))[0]!.geometry;
			expect(g.boundingSphere!.radius, `seed ${seed}`).toBeLessThan(0.75);
		}
	});

	it('stands every trunk and bush on the ground', () => {
		for (const piece of [kit.tree(), kit.tree({ pine: true }), kit.treeLine({ w: 8, d: 0.5, h: 3 }), kit.thicket({ w: 3, d: 2, h: 1.6 }), kit.bramble()]) {
			expect(new Box3().setFromObject(piece).min.y).toBeLessThanOrEqual(0.02);
		}
	});
});

describe('kinds of tree', () => {
	const alone = (add: (p: Parts) => void) => {
		const p = new Parts(5);
		add(p);
		return p.build('one');
	};

	it.each(SPECIES)('%s fits a boundary\'s budget and stands on the ground', (kind) => {
		for (const wild of [0, 0.5, 1]) {
			const mesh = alone((p) => addSpecies(p, kind, 0, 0, 3.6, 1.1, { rich: false, wild }));
			expect(triangles(mesh), `wild ${wild}`).toBeLessThanOrEqual(460);
			const box = new Box3().setFromObject(mesh);
			expect(box.min.y).toBeLessThanOrEqual(0.02);
			// None so short it reads as a bush, none so tall it hides the row behind.
			expect(box.max.y).toBeGreaterThan(2.2);
			expect(box.max.y).toBeLessThan(5.2);
		}
	});

	it('picks every roll a kind, and dead wood more often far from home', () => {
		const share = (wild: number) => Array.from({ length: 200 }, (_, i) => speciesFor('forest', wild, i / 200)).filter((k) => k === 'snag' || k === 'cedar').length;
		expect(share(1)).toBeGreaterThan(share(0) * 2);
	});

	it('reads the kind a block is named for', () => {
		expect(speciesNamed('oak-nw')).toBe('oak');
		expect(speciesNamed('apple-3')).toBe('apple');
		expect(speciesNamed('avenue-2e')).toBe('birch');
		expect(speciesNamed('tree-nw')).toBeNull();
	});
});

describe('landmarks', () => {
	const kinds = Object.keys(LANDMARK_SPAN) as Landmark[];

	it.each(kinds)('%s stays out of the room, over the boundary\'s own collider', (kind) => {
		for (const seed of [1, 2, 3, 4]) {
			const p = new Parts(seed);
			addLandmark(p, kind, 0, 0, 0, 0.5);
			const xyz = positions(p.build('one'))[0]!;
			let front = -Infinity;
			// Where the heir could walk into it: crowns higher up may lean over, as every tree's does.
			for (let i = 0; i < xyz.length; i += 3) if (xyz[i + 1]! < 1.9) front = Math.max(front, xyz[i + 2]!);
			// The origin is the wall's outer face, and the wall is 0.5 m thick.
			expect(front, `seed ${seed}`).toBeLessThanOrEqual(0.5);
		}
	});

	it.each(kinds)('%s has no faces fighting, whichever wall it stands on', (kind) => {
		const views = [new Vector3(0, -1, -1), new Vector3(0.6, -1, -1), new Vector3(-0.6, -1, -1)];
		for (const into of [0, Math.PI / 2, -Math.PI / 2]) {
			const p = new Parts(3);
			addLandmark(p, kind, 0, 0, into, 0.7);
			expect(findCoplanar(p.build('one'), { views, occlusion: true }).filter((f) => f.cm2 > 10), `${into}`).toEqual([]);
		}
	});

	it('takes only a span with room for it', () => {
		const line = (w: number, landmark?: Landmark) => triangles(kit.treeLine({ w, d: 0.5, h: 3, seed: 3, side: 'north', landmark }));
		expect(line(4, 'arch')).toBe(line(4));
		expect(line(12, 'arch')).not.toBe(line(12));
	});
});

describe('the woods beyond a room', () => {
	it.each([[24, 16], [14, 26]])('stand all round a %i by %i room, and none of them in it', (w, d) => {
		const xyz = positions(kit.woods({ w, d, h: 3, seed: 3 }))[0]!;
		const past = { north: 0, south: 0, east: 0, west: 0 };
		for (let i = 0; i < xyz.length; i += 3) {
			const [x, y, z] = [xyz[i]!, xyz[i + 1]!, xyz[i + 2]!];
			past.north = Math.max(past.north, -d / 2 - z);
			past.south = Math.max(past.south, z - d / 2);
			past.east = Math.max(past.east, x - w / 2);
			past.west = Math.max(past.west, -w / 2 - x);
			// The ground laps under the floor; nothing above it comes inside the walls.
			if (y > 0) expect(Math.max(Math.abs(x) - w / 2, Math.abs(z) - d / 2)).toBeGreaterThan(0);
		}
		for (const [side, reach] of Object.entries(past)) expect(reach, side).toBeGreaterThan(3);
	});

	it('costs under 6,000 triangles for the largest room', () => {
		for (const seed of [1, 2, 3]) expect(triangles(kit.woods({ w: 30, d: 26, h: 3, seed }))).toBeLessThan(6000);
	});
});

describe('burnt pieces (scorched rooms)', () => {
	const greenish = (o: Object3D) => {
		let green = 0;
		for (const m of meshes(o)) {
			const c = m.geometry.getAttribute('color');
			for (let i = 0; i < c.count; i++) if (c.getY(i) > c.getX(i) * 1.15 && c.getY(i) > c.getZ(i) * 1.15) green++;
		}
		return green;
	};

	it('chars trees, brush and boundary woods: no green left', () => {
		const f = { w: 4, d: 3, h: 3, seed: 2 };
		expect(greenish(kit.grove(f))).toBeGreaterThan(0);
		for (const piece of [kit.grove({ ...f, burnt: true }), kit.thicket({ ...f, burnt: true }), kit.treeLine({ w: 8, d: 0.5, h: 3, seed: 2, burnt: true }), kit.rockPile({ ...f, burnt: true })]) {
			expect(greenish(piece)).toBe(0);
		}
	});

	it('keeps embers glowing on a charred stump', () => {
		const stump = meshes(kit.stump({ burnt: true }))[0]!;
		const c = stump.geometry.getAttribute('color');
		let orange = 0;
		for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.6 && c.getX(i) > c.getZ(i) * 3) orange++;
		expect(orange).toBeGreaterThan(0);
	});

	it('lays ash, not grass, on scorched ground', () => {
		expect(greenish(kit.ground({ x: 0, z: 0, w: 10, d: 8 }, 'ash', 3))).toBe(0);
		expect(greenish(kit.scatter({ w: 12, d: 10, area: 'forest', burnt: true }))).toBe(0);
	});
});
