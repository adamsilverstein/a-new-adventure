import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, OctahedronGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { materials } from '../materials';
import { PALETTE } from '../palette';
import { addEarthWall } from './earth';
import { fallenLeafShape, fernShape, limb, petalShape, tuftShape } from './foliage';
import type { Area } from './nature';
import { lumpy, Parts, patches, shape } from './parts';

export interface Rect {
	x: number;
	z: number;
	w: number;
	d: number;
}

/** Floor styles: the two outdoor areas, flagstones for interiors (cellar, chapel), and ash for scorched ground. */
export type FloorStyle = Area | 'stone' | 'ash';

const GROUND: Record<FloorStyle, { low: number; mid: number; high: number; edge: number }> = {
	// Burned ground: pale grey ash with char in the hollows, so a scorched room reads at once while
	// pits and enemies stay dark against it (about 3:1, like the green floor).
	ash: { low: 0x7c7872, mid: 0xaaa69e, high: 0xccc8c0, edge: 0x1c1814 },
	stone: { low: 0x7e766c, mid: 0x9a8f84, high: 0xb2a698, edge: PALETTE.stoneDark },
	village: { low: 0x4f8a3a, mid: PALETTE.grass, high: 0x86b84e, edge: PALETTE.pathDark },
	forest: { low: 0x46662a, mid: PALETTE.moss, high: 0x7aa244, edge: PALETTE.barkDark },
};

/**
 * A floor slab with soft colour patches on top, sampled in room space so
 * neighbouring slabs (around pits) line up. Top at y = 0, `slab` thick.
 */
export function ground({ x, z, w, d }: Rect, area: FloorStyle = 'village', seed = 1, slab = 0.5): Mesh {
	const sx = Math.max(1, Math.min(48, Math.round(w / 1.2)));
	const sz = Math.max(1, Math.min(48, Math.round(d / 1.2)));
	const geo = new BoxGeometry(w, slab, d, sx, 1, sz);
	// Drop the underside: nobody sees it, and at this grid size it is a third of the triangles.
	const bottom = geo.groups[3]!;
	const index = Array.from(geo.index!.array);
	index.splice(bottom.start, bottom.count);
	geo.setIndex(index);
	geo.clearGroups();
	geo.translate(x, -slab / 2, z);
	const pos = geo.getAttribute('position');
	const col = new Float32Array(pos.count * 3);
	const g = GROUND[area];
	const low = new Color(g.low);
	const mid = new Color(g.mid);
	const high = new Color(g.high);
	const edge = new Color(g.edge);
	const c = new Color();
	for (let i = 0; i < pos.count; i++) {
		const top = pos.getY(i) > -0.01;
		if (!top) {
			edge.toArray(col, i * 3);
			continue;
		}
		const n = patches(pos.getX(i), pos.getZ(i), seed);
		if (n < 0.5) c.lerpColors(low, mid, n / 0.5);
		else c.lerpColors(mid, high, (n - 0.5) / 0.5);
		c.toArray(col, i * 3);
	}
	geo.deleteAttribute('uv');
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	const mesh = new Mesh(geo, materials.vertex);
	mesh.name = 'kit:ground';
	mesh.receiveShadow = true;
	mesh.userData.noCutaway = true;
	return mesh;
}

/** Where each bloom of `doorstepFlowers` lies: across, towards the yard, up, and its colour. White, yellow and red. */
const BLOOMS: readonly [number, number, number, number][] = [
	[-0.3, 0.04, 0.12, 0xd8322c], [-0.17, -0.1, 0.2, 0xfff8e8], [0, -0.12, 0.24, 0xf6cc3c], [0.17, -0.1, 0.2, 0xd8322c], [0.3, 0.04, 0.12, 0xfff8e8],
	[-0.14, 0.09, 0.2, 0xf6cc3c], [0.01, 0.06, 0.27, 0xd8322c], [0.15, 0.09, 0.2, 0xfff8e8], [-0.01, 0.2, 0.17, 0xfff8e8],
];

/** Flowers left at a door: one bunch laid stems to the yard, tied with a ribbon. As wide as the heir's shoulders, to be found from across the square. No collision. */
export function doorstepFlowers({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const stem = shape('scatter:stem', () => new ConeGeometry(0.014, 0.2, 3, 1, true));
	const petals = shape('scatter:petals', () => petalShape(6));
	const heart = shape('scatter:heart', () => new OctahedronGeometry(0.026, 0));
	const leaves = shape('doorstep:leaves', () => lumpy(new IcosahedronGeometry(1, 0), 0.25, 41));
	// Dark leaves under the blooms, so they part from the pale step.
	p.add(leaves, { color: PALETTE.leafDark, top: PALETTE.leaf, at: [0, 0.07, 0.02], scale: [0.4, 0.09, 0.2] });
	const tie = [0, 0.05, 0.36] as const;
	for (const [i, [x, z, y, colour]] of BLOOMS.entries()) {
		const [dx, dz] = [tie[0] - x, tie[2] - z];
		const long = Math.hypot(dx, dz);
		p.add(stem, { color: PALETTE.leafDark, top: PALETTE.leaf, at: [x + dx / 2, (y + tie[1]) / 2 - 0.03 + i * 0.004, z + dz / 2], rot: [Math.PI / 2, Math.atan2(dx, dz), 0], scale: [1.6, long * 5, 1.6] });
		// The cut end, past the ribbon.
		p.add(stem, { color: PALETTE.leafDark, top: PALETTE.leaf, at: [-dx * -0.18, 0.025 + i * 0.006, tie[2] + 0.07], rot: [Math.PI / 2, Math.atan2(dx, 0.5), 0], scale: [1.6, 0.8, 1.6] });
		const size = 1.6 + p.rng.next() * 0.2;
		p.add(petals, { color: colour, at: [x, y, z], rot: [0.5, p.rng.next(), 0], scale: [size, size, size] });
		p.add(heart, { color: colour === 0xf6cc3c ? 0x9a5a1e : 0xf0b030, at: [x, y + 0.02, z + 0.01], scale: [size * 1.2, size * 1.2, size * 1.2] });
	}
	p.add(new OctahedronGeometry(0.07, 0), { color: 0xa82f2f, top: 0xf0705c, at: tie as unknown as [number, number, number], scale: [1.4, 0.7, 0.7] });
	// Double-sided: petals are single planes.
	const g = new Group();
	g.name = 'kit:doorstep-flowers';
	const mesh = p.build('kit:doorstep-flowers:mesh', materials.cloth);
	mesh.userData.noCutaway = true;
	g.add(mesh);
	return g;
}

/**
 * Small ground detail scattered over a room, skipping `avoid` rects (blocks,
 * props, doorways): grass tufts and flowers in the village, ferns, mushrooms
 * and fallen leaves in the forest. One mesh, no shadows, no collision.
 * `grown`: the floor grows its own grass, ferns and flowers (`kit/living`), so leave those out.
 */
export function scatter({ w, d, area = 'village', seed = 1, avoid = [], burnt = false, grown = false }: { w: number; d: number; area?: Area; seed?: number; avoid?: Rect[]; burnt?: boolean; grown?: boolean }): Mesh {
	if (burnt) return ashScatter({ w, d, seed, avoid });
	const p = new Parts(seed);
	const count = Math.round(w * d * (area === 'forest' ? 0.12 : 0.09));
	const blocked = (x: number, z: number) => avoid.some((r) => Math.abs(x - r.x) < r.w / 2 + 0.4 && Math.abs(z - r.z) < r.d / 2 + 0.4);
	const tufts = [0, 1, 2].map((k) => shape(`scatter:tuft:${k}`, () => tuftShape(6 + k, 17 + k)));
	const ferns = [0, 1].map((k) => shape(`scatter:fern:${k}`, () => fernShape(6, 23 + k)));
	const stem = shape('scatter:stem', () => new ConeGeometry(0.014, 0.2, 3, 1, true));
	const petals = shape('scatter:petals', () => petalShape(6));
	const heart = shape('scatter:heart', () => new OctahedronGeometry(0.026, 0));
	const cap = shape('scatter:cap', () => new SphereGeometry(0.08, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2));
	const foot = shape('scatter:foot', () => new CylinderGeometry(0.016, 0.026, 0.1, 4, 1, true));
	const leaf = shape('scatter:leaf', fallenLeafShape);
	const pebbles = [0, 1, 2].map((k) => shape(`scatter:pebble:${k}`, () => lumpy(new IcosahedronGeometry(0.1, 0), 0.25, 31 + k)));
	for (let i = 0; i < count; i++) {
		const x = (p.rng.next() - 0.5) * (w - 1);
		const z = (p.rng.next() - 0.5) * (d - 1);
		if (blocked(x, z)) continue;
		const roll = p.rng.next();
		if (grown && (roll < 0.55 || (area !== 'forest' && roll < 0.8))) continue;
		if (roll < 0.55) {
			const size = 0.85 + p.rng.next() * 0.45;
			const turn: [number, number, number] = [0, p.rng.next() * 6, 0];
			if (area === 'forest' && p.rng.next() < 0.4) p.add(ferns[i % 2]!, { color: PALETTE.leafDark, top: PALETTE.moss, tint: 0.14, at: [x, 0, z], rot: turn, scale: [size, size, size] });
			else p.add(tufts[i % 3]!, { color: area === 'forest' ? PALETTE.leafDark : PALETTE.grassDeep, top: area === 'forest' ? PALETTE.moss : PALETTE.meadow, tint: 0.12, at: [x, 0, z], rot: turn, scale: [size, size, size] });
		} else if (roll < 0.8) {
			const a = p.rng.next() * 6;
			if (area === 'forest') {
				// A mushroom, with a small one at its foot.
				const colour = p.rng.next() < 0.5 ? PALETTE.mushroom : 0xd8b07a;
				for (const [off, s] of [[0, 1], [0.12, 0.6]] as const) {
					const at = [x + Math.sin(a) * off, z + Math.cos(a) * off] as const;
					p.add(cap, { color: colour, top: colour === PALETTE.mushroom ? 0xe88a70 : 0xecca98, at: [at[0], 0.09 * s, at[1]], scale: [s, s * 0.8, s] });
					p.add(foot, { color: 0xf0e4c8, at: [at[0], 0.045 * s, at[1]], scale: [s, s, s] });
				}
			} else {
				// Two blooms on leaning stems, in a little grass.
				const flower = [0xf4f0e0, 0xf0d050, 0xe87a8a, 0x9a8ae0][Math.floor(p.rng.next() * 4)] ?? 0xffffff;
				for (const [off, h] of [[0, 1], [0.13, 0.72]] as const) {
					const [fx, fz] = [x + Math.sin(a) * off, z + Math.cos(a) * off];
					p.add(stem, { color: PALETTE.grassDeep, at: [fx, 0.1 * h, fz], scale: [1, h, 1] });
					p.add(petals, { color: flower, at: [fx, 0.19 * h, fz], rot: [0.25, a + off, 0] });
					p.add(heart, { color: flower === 0xf0d050 ? 0xb87a2a : 0xf0c040, at: [fx, 0.2 * h, fz] });
				}
			}
		} else if (area === 'forest') {
			// Fallen leaves, in twos.
			for (let k = 0; k < 2; k++) {
				p.add(leaf, { color: [0xc0703a, 0xd8a040, 0x8a5a2a][Math.floor(p.rng.next() * 3)] ?? 0xc0703a, at: [x + k * 0.2, 0, z + (p.rng.next() - 0.5) * 0.25], rot: [0, p.rng.next() * 6, 0] });
			}
		} else {
			// A pebble and a chip off it.
			const s = 0.7 + p.rng.next() * 0.6;
			p.add(pebbles[i % 3]!, { color: PALETTE.stone, top: 0xc8bcae, tint: 0.1, at: [x, 0.03, z], rot: [0, s * 9, 0], scale: [1.3 * s, 0.6 * s, s] });
			p.add(pebbles[(i + 1) % 3]!, { color: PALETTE.stoneDark, top: PALETTE.stone, tint: 0.1, at: [x + 0.15 * s, 0.015, z + 0.08], scale: [0.55 * s, 0.35 * s, 0.5 * s] });
		}
	}
	// Double-sided: fallen leaves are single planes.
	const mesh = p.build('kit:scatter', materials.cloth);
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	return mesh;
}

/**
 * Burned-ground detail: grey ash drifts, charred sticks, glowing embers and the
 * odd dead tuft. Same density and avoid rules as `scatter`.
 */
function ashScatter({ w, d, seed, avoid }: { w: number; d: number; seed: number; avoid: Rect[] }): Mesh {
	const p = new Parts(seed);
	const count = Math.round(w * d * 0.12);
	const blocked = (x: number, z: number) => avoid.some((r) => Math.abs(x - r.x) < r.w / 2 + 0.4 && Math.abs(z - r.z) < r.d / 2 + 0.4);
	const drift = shape('ash:drift', () => lumpy(new IcosahedronGeometry(0.3, 0), 0.3, 7));
	const stick = shape('ash:stick', () => limb([[-0.28, 0, 0], [0, 0.02, 0.03], [0.26, 0, -0.02]], 0.04, 0.014));
	const twig = shape('ash:twig', () => limb([[0.02, 0.02, 0.03], [0.17, 0.03, 0.16]], 0.022, 0));
	const ember = shape('ash:ember', () => new OctahedronGeometry(0.05, 0));
	const tuft = shape('ash:tuft', () => tuftShape(5, 29));
	for (let i = 0; i < count; i++) {
		const x = (p.rng.next() - 0.5) * (w - 1);
		const z = (p.rng.next() - 0.5) * (d - 1);
		if (blocked(x, z)) continue;
		const roll = p.rng.next();
		if (roll < 0.35) {
			const s = 0.35 + p.rng.next() * 0.5;
			p.add(drift, { color: 0x5e5852, top: 0x8a847c, at: [x, 0.0, z], scale: [s * 1.4, 0.08, s], rot: [0, p.rng.next() * 3, 0] });
		} else if (roll < 0.65) {
			// A charred branch and its fork.
			const rot: [number, number, number] = [0, p.rng.next() * 6, 0];
			p.add(stick, { color: 0x1a1410, top: 0x3a302a, at: [x, 0.03, z], rot });
			p.add(twig, { color: 0x1a1410, top: 0x3a302a, at: [x, 0.03, z], rot });
		} else if (roll < 0.85) {
			p.add(ember, { color: PALETTE.ember, top: 0xffd080, at: [x, 0.03, z], scale: [1, 0.5, 1] });
		} else {
			// A dead tuft, scorched brown.
			p.add(tuft, { color: 0x3a2a1a, top: 0x8a6a3a, at: [x, 0, z], rot: [0, p.rng.next() * 6, 0], scale: [1.1, 0.7, 1.1] });
		}
	}
	// Double-sided, for the dead blades.
	const mesh = p.build('kit:scatter', materials.cloth);
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	return mesh;
}

/** How far inside a hole's edge its earth walls stand (a pit's, a river bank's), clear of the floor slab's own side. Metres. */
export const HOLE_WALL_INSET = 0.012;

/**
 * A pit: open-topped, its earth walls (stones and roots showing) darkening to
 * black, faces pointing inwards only. Seen from outside the room it has nothing to show, so it
 * never pokes out under a low wall (QA P3). Top at y = 0.
 */
export function pit({ w, d, depth = 2.5, seed = 1 }: { w: number; d: number; depth?: number; seed?: number }): Group {
	const p = new Parts(seed);
	// Just inside the hole's edge: on the edge itself a wall shares its plane with the side of the floor slab, and the two flicker (#435).
	const hw = w / 2 - HOLE_WALL_INSET;
	const hd = d / 2 - HOLE_WALL_INSET;
	addEarthWall(p, hw * 2, depth, [0, 0, -hd], 0, true);
	// The camera looks north, so it never sees the south wall.
	addEarthWall(p, hw * 2, depth, [0, 0, hd], Math.PI, false);
	addEarthWall(p, hd * 2, depth, [-hw, 0, 0], Math.PI / 2, true);
	addEarthWall(p, hd * 2, depth, [hw, 0, 0], -Math.PI / 2, true);
	p.add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), { color: 0x020202, at: [0, -depth, 0], tint: 0 });
	const group = new Group();
	group.name = 'kit:pit';
	const mesh = p.build('pit');
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	group.add(mesh);
	return group;
}
