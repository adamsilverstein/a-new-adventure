import { BoxGeometry, Color, ConeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, PlaneGeometry, SphereGeometry } from 'three';
import { materials } from '../materials';
import { PALETTE } from '../palette';
import type { Area } from './nature';
import { lumpy, Parts, patches } from './parts';

export interface Rect {
	x: number;
	z: number;
	w: number;
	d: number;
}

/** Floor styles: the two outdoor areas, plus flagstones for interiors (cellar, chapel). */
export type FloorStyle = Area | 'stone';

const GROUND: Record<FloorStyle, { low: number; mid: number; high: number; edge: number }> = {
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

/**
 * Small ground detail scattered over a room, skipping `avoid` rects (blocks,
 * props, doorways): grass tufts and flowers in the village, ferns, mushrooms
 * and fallen leaves in the forest. One mesh, no shadows, no collision.
 */
export function scatter({ w, d, area = 'village', seed = 1, avoid = [] }: { w: number; d: number; area?: Area; seed?: number; avoid?: Rect[] }): Mesh {
	const p = new Parts(seed);
	const count = Math.round(w * d * (area === 'forest' ? 0.16 : 0.12));
	const blocked = (x: number, z: number) => avoid.some((r) => Math.abs(x - r.x) < r.w / 2 + 0.4 && Math.abs(z - r.z) < r.d / 2 + 0.4);
	for (let i = 0; i < count; i++) {
		const x = (p.rng.next() - 0.5) * (w - 1);
		const z = (p.rng.next() - 0.5) * (d - 1);
		if (blocked(x, z)) continue;
		const roll = p.rng.next();
		if (roll < 0.55) {
			// Tuft: three blades.
			for (let k = 0; k < 3; k++) {
				p.add(new ConeGeometry(0.05, 0.3 + p.rng.next() * 0.15, 3), {
					color: area === 'forest' ? PALETTE.leafDark : PALETTE.grassDeep,
					top: area === 'forest' ? PALETTE.moss : PALETTE.meadow,
					at: [x + (k - 1) * 0.07, 0.15, z + (p.rng.next() - 0.5) * 0.08],
					rot: [(p.rng.next() - 0.5) * 0.5, 0, (k - 1) * 0.35],
				});
			}
		} else if (roll < 0.8) {
			if (area === 'forest') {
				p.add(new SphereGeometry(0.07, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), { color: p.rng.next() < 0.5 ? PALETTE.mushroom : 0xd8b07a, at: [x, 0.09, z] });
				p.add(new ConeGeometry(0.02, 0.09, 4), { color: 0xf0e4c8, at: [x, 0.045, z] });
			} else {
				const flower = [0xf4f0e0, 0xf0d050, 0xe87a8a, 0x9a8ae0][Math.floor(p.rng.next() * 4)] ?? 0xffffff;
				p.add(new ConeGeometry(0.015, 0.2, 3), { color: PALETTE.grassDeep, at: [x, 0.1, z] });
				p.add(new SphereGeometry(0.06, 5, 3), { color: flower, at: [x, 0.22, z] });
			}
		} else {
			// Pebble, or a fallen leaf in the forest.
			if (area === 'forest') {
				p.add(new PlaneGeometry(0.18, 0.12).rotateX(-Math.PI / 2), { color: [0xc0703a, 0xd8a040, 0x8a5a2a][Math.floor(p.rng.next() * 3)] ?? 0xc0703a, at: [x, 0.012, z], rot: [0, p.rng.next() * 3, 0] });
			} else {
				p.add(lumpy(new IcosahedronGeometry(0.07 + p.rng.next() * 0.06, 0), 0.2, seed + i), { color: PALETTE.stone, top: 0xc8bcae, at: [x, 0.03, z], scale: [1.3, 0.5, 1] });
			}
		}
	}
	// Double-sided: fallen leaves are single planes.
	const mesh = p.build('kit:scatter', materials.cloth);
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	return mesh;
}

/**
 * A pit: open-topped, its earth walls darkening to black, faces pointing
 * inwards only. Seen from outside the room it has nothing to show, so it
 * never pokes out under a low wall (QA P3). Top at y = 0.
 */
export function pit({ w, d, depth = 2.5, seed = 1 }: { w: number; d: number; depth?: number; seed?: number }): Group {
	const p = new Parts(seed);
	const wall = (len: number, at: [number, number, number], ry: number) =>
		p.add(new PlaneGeometry(len, depth, Math.max(1, Math.round(len)), 2), { color: 0x050404, top: PALETTE.barkDark, at, rot: [0, ry, 0], tint: 0.04 });
	wall(w, [0, -depth / 2, -d / 2], 0);
	wall(w, [0, -depth / 2, d / 2], Math.PI);
	wall(d, [-w / 2, -depth / 2, 0], Math.PI / 2);
	wall(d, [w / 2, -depth / 2, 0], -Math.PI / 2);
	p.add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), { color: 0x020202, at: [0, -depth, 0], tint: 0 });
	const group = new Group();
	group.name = 'kit:pit';
	const mesh = p.build('pit');
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	group.add(mesh);
	return group;
}
