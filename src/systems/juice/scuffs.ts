import type { Scuff } from '@core/kingdom';
import { CircleGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Material } from 'three';

/** Append a scuff, dropping the oldest beyond `max`. Mutates and returns `list`. */
export function addScuff(list: Scuff[], scuff: Scuff, max: number): Scuff[] {
	list.push(scuff);
	if (list.length > max) list.splice(0, list.length - max);
	return list;
}

/** Older marks fade, so a room reads its own history: fresh this generation, faint from grandad's. */
export function scuffOpacity(kind: Scuff['kind'], age: number): number {
	const base = kind === 'scorch' ? 0.62 : kind === 'crack' ? 0.7 : 0.45;
	return base * Math.max(0.45, 1 - age * 0.18);
}

/** Stable pseudo-random in [0, 1) from a mark's position, so a mark looks the same every visit. */
export function hash01(x: number, z: number, salt = 0): number {
	const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
	return s - Math.floor(s);
}

/**
 * Floor decals for one room's scuffs. Rebuilt on room entry from the save,
 * appended to as new marks land. Flat, dark, unlit, slightly above the floor.
 */
export class ScuffLayer {
	readonly group = new Group();
	private readonly disc = new CircleGeometry(1, 9);
	private readonly strip = new PlaneGeometry(1, 0.12);
	private readonly materials = new Map<string, MeshBasicMaterial>();
	private layer = 0;

	constructor() {
		this.group.name = 'juice:scuffs';
	}

	get count(): number {
		return this.group.children.length;
	}

	rebuild(scuffs: readonly Scuff[], generation: number): void {
		this.clear();
		for (const s of scuffs) this.add(s, generation);
	}

	add(s: Scuff, generation: number): void {
		const mat = this.material(s.kind, generation - s.generation);
		const angle = hash01(s.x, s.z) * Math.PI * 2;
		// Each new mark sits a hair higher than the last so overlaps never z-fight.
		const y = 0.012 + (this.layer++ % 40) * 0.0004;
		if (s.kind === 'crack') {
			const crack = new Group();
			const arms = 5 + Math.floor(hash01(s.x, s.z, 1) * 3);
			for (let i = 0; i < arms; i++) {
				const len = s.r * (0.6 + hash01(s.x, s.z, i + 2) * 0.6);
				const arm = new Mesh(this.strip, mat);
				arm.rotation.set(-Math.PI / 2, 0, angle + (i / arms) * Math.PI * 2);
				arm.scale.set(len, 1, 1);
				const a = angle + (i / arms) * Math.PI * 2;
				arm.position.set(Math.cos(a) * len * 0.5, 0, -Math.sin(a) * len * 0.5);
				crack.add(arm);
			}
			crack.position.set(s.x, y, s.z);
			this.group.add(crack);
			return;
		}
		const mesh = new Mesh(this.disc, mat);
		mesh.rotation.set(-Math.PI / 2, 0, angle);
		// Scuffs are skid-shaped, scorches round.
		const stretch = s.kind === 'scuff' ? 1.3 + hash01(s.x, s.z, 9) * 0.4 : 1;
		mesh.scale.set(s.r * stretch, s.r, 1);
		mesh.position.set(s.x, y, s.z);
		this.group.add(mesh);
	}

	clear(): void {
		this.group.clear();
		this.layer = 0;
	}

	dispose(): void {
		this.clear();
		this.disc.dispose();
		this.strip.dispose();
		for (const m of this.materials.values()) m.dispose();
	}

	private material(kind: Scuff['kind'], age: number): Material {
		const opacity = scuffOpacity(kind, Math.max(0, age));
		const key = `${kind}:${opacity.toFixed(2)}`;
		let mat = this.materials.get(key);
		if (!mat) {
			mat = new MeshBasicMaterial({
				color: kind === 'scorch' ? 0x16110f : kind === 'crack' ? 0x221c1a : 0x3a3028,
				transparent: true,
				opacity,
				depthWrite: false,
				polygonOffset: true,
				polygonOffsetFactor: -2,
			});
			this.materials.set(key, mat);
		}
		return mat;
	}
}
