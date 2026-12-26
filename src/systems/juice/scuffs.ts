import type { Scuff } from '@core/kingdom';
import { PALETTE } from '@art/palette';
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Mesh, MeshLambertMaterial } from 'three';
import { MAX_SCUFFS_PER_ROOM } from './recipes';

/** Append a scuff, dropping the oldest beyond `max`. Mutates and returns `list`. */
export function addScuff(list: Scuff[], scuff: Scuff, max: number): Scuff[] {
	list.push(scuff);
	if (list.length > max) list.splice(0, list.length - max);
	return list;
}

/** Older marks fade, so a room reads its own history: fresh this generation, faint from grandad's. */
export function scuffOpacity(kind: Scuff['kind'], age: number): number {
	const base = kind === 'scorch' ? 0.6 : kind === 'crack' ? 0.7 : 0.72;
	return base * Math.max(0.45, 1 - age * 0.18);
}

/** Stable pseudo-random in [0, 1) from a mark's position, so a mark looks the same every visit. */
export function hash01(x: number, z: number, salt = 0): number {
	const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
	return s - Math.floor(s);
}

/** Height over the floor. */
const LIFT = 0.012;
/** Points round a worn patch. */
const SPOKES = 14;
/** Corners a mark may use: a patch, its streaks and its crumbs come to under this. */
const MARK_CORNERS = 240;
/** Corners in the shared mesh: a full room, and one over for the mark that pushes the oldest out. */
const CAPACITY = MARK_CORNERS * (MAX_SCUFFS_PER_ROOM + 1);

interface Look {
	/** Bare ground through the middle, and nearer the rim. */
	mid: Color;
	rim: Color;
	/** Heel drags and thrown crumbs. */
	light: Color;
	dark: Color;
}

/** Trodden earth: browns that sit on grass, boards and stone alike. Lit like the floor, so it is no darker than its shade. */
const LOOKS: Record<'scuff' | 'scorch', Look> = {
	scuff: { mid: new Color(PALETTE.pathDark), rim: new Color(0x86653f), light: new Color(0xb08a58), dark: new Color(0x644a2c) },
	scorch: { mid: new Color(0x3c322c), rim: new Color(0x5c4a38), light: new Color(0x8a847c), dark: new Color(0x2c2420) },
};
const CRACK = new Color(0x3a302a);

type Point = readonly [x: number, z: number];
type Corner = readonly [at: Point, colour: Color, alpha: number];

/**
 * Floor decals for one room's scuffs. Rebuilt on room entry from the save,
 * appended to as new marks land. All of them share one mesh, so a room full of
 * marks is one draw call; their soft rims are per-corner alpha, not a texture.
 */
export class ScuffLayer {
	readonly group = new Group();
	private readonly positions = new Float32Array(CAPACITY * 3);
	private readonly colours = new Float32Array(CAPACITY * 4);
	private readonly geometry = new BufferGeometry();
	private readonly material = new MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
	private readonly mesh = new Mesh(this.geometry, this.material);
	private marks = 0;
	private corners = 0;

	constructor() {
		this.group.name = 'juice:scuffs';
		const normals = new Float32Array(CAPACITY * 3);
		for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
		this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage));
		this.geometry.setAttribute('color', new BufferAttribute(this.colours, 4).setUsage(DynamicDrawUsage));
		this.geometry.setAttribute('normal', new BufferAttribute(normals, 3));
		this.mesh.receiveShadow = true;
		// Its marks lie anywhere in the room, and move as they are added.
		this.mesh.frustumCulled = false;
		// After the floor, before every other see-through thing: it is sorted by one point for the whole room, so a mark could cover an enemy's warning ring.
		this.mesh.renderOrder = -1;
		this.group.add(this.mesh);
		this.show();
	}

	get count(): number {
		return this.marks;
	}

	rebuild(scuffs: readonly Scuff[], generation: number): void {
		this.clear();
		for (const s of scuffs) this.draw(s, generation);
		this.show();
	}

	add(s: Scuff, generation: number): void {
		this.draw(s, generation);
		this.show();
	}

	/** Draw one empty triangle, so the shader is built before a fight. */
	warm(on: boolean): void {
		if (this.corners > 0) return;
		// The last room's marks are still in the arrays.
		this.positions.fill(0, 0, 9);
		this.geometry.getAttribute('position').needsUpdate = true;
		this.geometry.setDrawRange(0, on ? 3 : 0);
		this.mesh.visible = on;
	}

	clear(): void {
		this.marks = 0;
		this.corners = 0;
		this.show();
	}

	dispose(): void {
		this.clear();
		this.geometry.dispose();
		this.material.dispose();
	}

	private show(): void {
		this.geometry.setDrawRange(0, this.corners);
		this.mesh.visible = this.corners > 0;
		this.geometry.getAttribute('position').needsUpdate = true;
		this.geometry.getAttribute('color').needsUpdate = true;
	}

	private draw(s: Scuff, generation: number): void {
		this.marks++;
		const alpha = scuffOpacity(s.kind, Math.max(0, generation - s.generation));
		if (s.kind === 'crack') this.crack(s, alpha);
		else this.patch(s, LOOKS[s.kind], alpha);
	}

	/** Worn ground: a ragged patch that fades into the floor, heel drags across it and crumbs thrown up by them. */
	private patch(s: Scuff, look: Look, alpha: number): void {
		const h = (salt: number) => hash01(s.x, s.z, salt);
		const angle = h(0) * Math.PI * 2;
		// Trodden patches are skid-shaped, burns round.
		const stretch = s.kind === 'scuff' ? 1.3 + h(9) * 0.4 : 1.1;
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		/** From the mark's own axes, the skid along x, in units of its radius. */
		const at = (x: number, z: number): Point => [s.x + (x * stretch * cos - z * sin) * s.r, s.z + (x * stretch * sin + z * cos) * s.r];
		const round = (i: number, r: number): Point => {
			const a = ((i % SPOKES) / SPOKES) * Math.PI * 2;
			return at(Math.cos(a) * r, Math.sin(a) * r);
		};
		const inner = (i: number) => round(i, 0.42 + h(20 + (i % SPOKES)) * 0.26);
		const outer = (i: number) => round(i, 1.02 + h(40 + (i % SPOKES)) * 0.16);
		const middle = at(0, 0);
		for (let i = 0; i < SPOKES; i++) {
			const [a, b, c, d] = [inner(i), inner(i + 1), outer(i), outer(i + 1)];
			const worn = alpha * 0.8;
			this.tri([middle, look.mid, alpha], [a, look.rim, worn], [b, look.rim, worn]);
			this.tri([a, look.rim, worn], [b, look.rim, worn], [d, look.rim, 0]);
			this.tri([a, look.rim, worn], [d, look.rim, 0], [c, look.rim, 0]);
		}
		// Heel drags along the skid, or soot flung out of a burn. Tapered, and gone at both ends.
		for (let i = 0; i < 6; i++) {
			const colour = i % 2 ? look.light : look.dark;
			const lean = s.kind === 'scuff' ? (h(60 + i) - 0.5) * 1.5 : (i / 6) * Math.PI * 2 + h(60 + i) * 0.7;
			const len = 0.14 + h(70 + i) * 0.22;
			const [dx, dz] = [Math.cos(lean), Math.sin(lean)];
			const [mx, mz] = s.kind === 'scuff' ? [(h(80 + i) - 0.5) * 0.9, (i / 5 - 0.5) * 0.95] : [dx * 0.45, dz * 0.45];
			const wide = 0.05 + h(90 + i) * 0.05;
			const [from, to] = [at(mx - dx * len, mz - dz * len), at(mx + dx * len, mz + dz * len)];
			const [left, right] = [at(mx - dz * wide, mz + dx * wide), at(mx + dz * wide, mz - dx * wide)];
			for (const end of [from, to]) this.tri([end, colour, 0], [left, colour, alpha], [right, colour, alpha]);
		}
		for (let i = 0; i < 7; i++) {
			const a = h(100 + i) * Math.PI * 2;
			const out = 0.35 + h(110 + i) * 0.45;
			const size = 0.035 + h(120 + i) * 0.04;
			const [x, z] = [Math.cos(a) * out, Math.sin(a) * out];
			const colour = i % 3 ? look.dark : look.light;
			const [p, q, r] = [0, 1, 2].map((k): Corner => [at(x + Math.cos(a + k * 2.1) * size, z + Math.sin(a + k * 2.1) * size), colour, alpha]) as [Corner, Corner, Corner];
			this.tri(p, q, r);
		}
	}

	/** Thin arms from the middle, each running out to a point. */
	private crack(s: Scuff, alpha: number): void {
		const angle = hash01(s.x, s.z) * Math.PI * 2;
		const arms = 5 + Math.floor(hash01(s.x, s.z, 1) * 3);
		for (let i = 0; i < arms; i++) {
			const a = angle + (i / arms) * Math.PI * 2;
			const len = s.r * (0.6 + hash01(s.x, s.z, i + 2) * 0.6);
			const [dx, dz] = [Math.cos(a), Math.sin(a)];
			this.tri([[s.x + dx * len, s.z + dz * len], CRACK, alpha], [[s.x + dz * 0.06, s.z - dx * 0.06], CRACK, alpha], [[s.x - dz * 0.06, s.z + dx * 0.06], CRACK, alpha]);
		}
	}

	/** One triangle, wound to face up whichever way round it is given. */
	private tri(a: Corner, b: Corner, c: Corner): void {
		if (this.corners + 3 > CAPACITY) return;
		const [[ax, az], [bx, bz], [cx, cz]] = [a[0], b[0], c[0]];
		const down = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0;
		this.corner(a);
		this.corner(down ? c : b);
		this.corner(down ? b : c);
	}

	private corner([[x, z], colour, alpha]: Corner): void {
		const i = this.corners++;
		this.positions.set([x, LIFT, z], i * 3);
		this.colours.set([colour.r, colour.g, colour.b, alpha], i * 4);
	}
}
