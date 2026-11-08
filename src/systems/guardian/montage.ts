import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type BufferGeometry, type Material } from 'three';
import type { BlockDef, RoomDef, RoomStateDef } from '../world/rooms';

/** Diorama width in metres; rooms are scaled to fit it. */
const SIZE = 1.7;
/**
 * Tallest a miniature tree may stand above its plate, in metres. The plate is tipped
 * towards the camera, so anything taller pokes out of the frame and reads as a real
 * tree in front of the seal (QA #125: a grove's cone hid the middle diorama).
 */
export const DIORAMA_TREE_MAX = 0.16;

const BLOCK_COLOURS: Record<BlockDef['kind'], number> = {
	wall: 0x8a7f72,
	pillar: 0x9a8f80,
	platform: 0xa89878,
	gap: 0x1c1712,
	water: 0x4f8fb8,
	rubble: 0x7d7064,
	tree: 0x3f7a3a,
	plank: 0x8f6a44,
};

export interface Diorama {
	group: Group;
	/** Show the state the room was in, or the one the family left it in. */
	show(which: 'from' | 'to'): void;
	/** 0..1, for fading in and out. */
	setOpacity(o: number): void;
	dispose(): void;
}

/**
 * A miniature of one room in two states, built from its room data: the floor,
 * its blocks as little boxes (trees as green cones on trunks), its props as
 * pegs. Small and flat-shaded, so the change reads as shape, not texture.
 */
export function buildDiorama(room: Pick<RoomDef, 'size'>, from: RoomStateDef, to: RoomStateDef): Diorama {
	const group = new Group();
	group.name = 'guardian:diorama';
	const geometries: BufferGeometry[] = [];
	const materials: Material[] = [];
	const mats = new Map<number, MeshStandardMaterial>();
	const mat = (colour: number, emissive = 0x000000) => {
		const key = colour * 7 + emissive;
		let m = mats.get(key);
		if (!m) {
			m = new MeshStandardMaterial({ color: colour, emissive, emissiveIntensity: 0.25, roughness: 0.8, flatShading: true, transparent: true });
			mats.set(key, m);
			materials.push(m);
		}
		return m;
	};
	const track = <T extends BufferGeometry>(g: T): T => (geometries.push(g), g);
	const scale = SIZE / Math.max(room.size.width, room.size.depth);

	// Shared floor plate under both states, with a warm rim so it reads as a vision.
	const plate = new Mesh(track(new BoxGeometry(room.size.width * scale + 0.08, 0.06, room.size.depth * scale + 0.08)), mat(0xffe6a8, 0xffc860));
	plate.position.y = -0.04;
	const floor = new Mesh(track(new PlaneGeometry(room.size.width * scale, room.size.depth * scale)), mat(0x6f6656));
	floor.rotation.x = -Math.PI / 2;
	group.add(plate, floor);

	const box = track(new BoxGeometry(1, 1, 1));
	const cone = track(new CylinderGeometry(0, 0.5, 1, 6));
	const peg = track(new CylinderGeometry(0.5, 0.5, 1, 6));

	function layer(state: RoomStateDef): Group {
		const g = new Group();
		for (const b of state.blocks) {
			if (b.kind === 'tree') {
				// Groves, hedges and thickets (long or low tree blocks) keep their footprint as a low green mat;
				// a single trunk is a small cone. Either way it stays under DIORAMA_TREE_MAX.
				const long = Math.max(b.w, b.d) > 1.6 * Math.min(b.w, b.d);
				if (long || (b.h ?? 3) < 2) {
					const h = DIORAMA_TREE_MAX * 0.4;
					const thicket = new Mesh(box, mat(BLOCK_COLOURS.tree));
					thicket.name = 'diorama:tree';
					thicket.scale.set(b.w * scale, h, b.d * scale);
					thicket.position.set(b.x * scale, h / 2 + 0.002, b.z * scale);
					g.add(thicket);
					continue;
				}
				const top = new Mesh(cone, mat(BLOCK_COLOURS.tree));
				top.name = 'diorama:tree';
				const height = Math.min(Math.min(b.w, b.d) * scale * 1.6, DIORAMA_TREE_MAX - 0.02);
				const r = height / 1.6;
				top.scale.set(r, height, r);
				top.position.set(b.x * scale, height / 2 + 0.02, b.z * scale);
				g.add(top);
				continue;
			}
			const h = b.kind === 'gap' ? 0.01 : b.kind === 'water' ? 0.015 : Math.max(0.02, (b.h ?? (b.kind === 'wall' ? 3 : 1)) * scale);
			const m = new Mesh(box, mat(BLOCK_COLOURS[b.kind]));
			m.scale.set(b.w * scale, h, b.d * scale);
			m.position.set(b.x * scale, h / 2 + 0.002, b.z * scale);
			g.add(m);
		}
		for (const p of state.props) {
			if (p.kind === 'house') continue;
			const m = new Mesh(peg, mat(p.kind === 'bramble' ? 0x5b7a2c : 0xb98a52));
			const r = 0.5 * scale;
			m.scale.set(r * 2, r * 2, r * 2);
			m.position.set(p.x * scale, r, p.z * scale);
			g.add(m);
		}
		group.add(g);
		return g;
	}
	const before = layer(from);
	const after = layer(to);
	after.visible = false;

	return {
		group,
		show(which) {
			before.visible = which === 'from';
			after.visible = which === 'to';
		},
		setOpacity(o) {
			group.visible = o > 0.01;
			for (const m of materials) m.opacity = o;
		},
		dispose() {
			for (const m of materials) m.dispose();
			for (const g of geometries) g.dispose();
		},
	};
}
