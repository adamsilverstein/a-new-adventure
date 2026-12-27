import { Box3, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Object3D, RingGeometry, type Scene, Vector3 } from 'three';

/**
 * Mark a figure whose meshes shouldn't be measured, by its shadow's radius in metres. Enemies and
 * guardians aren't marked: they have a flat shadow of their own at every step.
 */
export const FOOTPRINT = 'footprint';

const MOST = 160;
/** Seconds between looks for what stands in the room: pots break, rooms change. */
const LOOK = 0.5;
/** Shadow under the middle, and its colour. */
const DARK = 0.5;
const COLOUR = 0x0a0c24;
/** What is lower than this, or starts higher, throws none worth drawing; what is wider is a wall or the ground. Metres. */
const LOW = 0.3;
const LIFTED = 0.4;
const WIDE = 5.5;
/** How far a shadow slides away from the sun, for each metre its owner stands tall. */
const LEAN = { x: 0.1, z: -0.07 };

interface Print {
	x: number;
	z: number;
	/** Half-sizes. */
	w: number;
	d: number;
}

const box = new Box3();
const at = new Vector3();

/** The round shadow of a still thing, if it throws one. */
export function printOf(mesh: Mesh): Print | null {
	if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
	box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
	const w = (box.max.x - box.min.x) / 2;
	const d = (box.max.z - box.min.z) / 2;
	const tall = box.max.y - Math.max(0, box.min.y);
	if (tall < LOW || box.min.y > LIFTED || Math.max(w, d) * 2 > WIDE || !(Math.min(w, d) > 0.1)) return null;
	return { x: (box.min.x + box.max.x) / 2 + tall * LEAN.x, z: (box.min.z + box.max.z) / 2 + tall * LEAN.z, w: w * 1.1, d: d * 1.1 };
}

/** A disc on the floor, dark in the middle and clear at its edge. */
function disc(): RingGeometry {
	const g = new RingGeometry(0.001, 1, 20, 4);
	const p = g.attributes.position!;
	const colours: number[] = [];
	for (let i = 0; i < p.count; i++) {
		const r = Math.min(1, Math.hypot(p.getX(i), p.getY(i)));
		colours.push(1, 1, 1, (1 - r * r) ** 1.2);
	}
	return g.setAttribute('color', new Float32BufferAttribute(colours, 4)).rotateX(-Math.PI / 2) as RingGeometry;
}

/**
 * Soft round shadows for the last quality step, which has no others (#668): under the heir, the villagers, and the trees and
 * things that stand in a room. One draw call, and none at the steps with real shadows.
 */
export class Footprints {
	private readonly mesh = new InstancedMesh(disc(), new MeshBasicMaterial({ color: COLOUR, vertexColors: true, transparent: true, depthWrite: false, fog: false }), MOST);
	private still: Print[] = [];
	private figures: Object3D[] = [];
	private since = Infinity;
	/** Frames left to draw it at no size, so that the step it is for builds no shader. */
	private warm = 2;
	private readonly m = new Matrix4();

	constructor(private readonly scene: Scene) {
		this.mesh.name = 'footprints';
		this.mesh.frustumCulled = false;
		this.mesh.userData.noCutaway = true;
		scene.add(this.mesh);
	}

	/** Before a frame is drawn. `strength` is what the sun's own shadows leave to do. */
	update(strength: number, dt: number): void {
		const { mesh, m } = this;
		mesh.visible = strength > 0 || this.warm > 0;
		if (strength <= 0) {
			this.since = Infinity;
			if (this.warm > 0) {
				this.warm--;
				mesh.count = 1;
				mesh.setMatrixAt(0, m.makeScale(0, 0, 0));
				mesh.instanceMatrix.needsUpdate = true;
			}
			return;
		}
		this.warm = 0;
		this.since += dt;
		if (this.since >= LOOK) this.look();
		let n = 0;
		const put = (x: number, z: number, w: number, d: number) => {
			if (n < MOST) mesh.setMatrixAt(n++, m.makeScale(w, 1, d).setPosition(x, 0.02, z));
		};
		for (const f of this.figures) {
			f.getWorldPosition(at);
			const r = f.userData[FOOTPRINT] as number;
			// Nothing under somebody falling into a hole.
			if (f.visible && f.parent && at.y > -0.2) put(at.x, at.z, r, r);
		}
		// A second, smaller one makes the middle darker: a tree or a pot has no legs to show the ground between.
		for (const p of this.still) for (const k of [1, 0.7]) put(p.x, p.z, p.w * k, p.d * k);
		mesh.count = n;
		mesh.instanceMatrix.needsUpdate = true;
		mesh.material.opacity = DARK * strength;
	}

	private look(): void {
		this.since = 0;
		this.still = [];
		this.figures = [];
		this.scene.updateMatrixWorld();
		const walk = (o: Object3D) => {
			if (!o.visible) return;
			if (o.userData[FOOTPRINT] !== undefined) return void this.figures.push(o);
			if (o instanceof Mesh && o.castShadow && !(o instanceof InstancedMesh)) {
				const p = printOf(o);
				if (p) this.still.push(p);
			}
			for (const c of o.children) walk(c);
		};
		for (const o of this.scene.children) if (o.name.startsWith('room:') || o.userData[FOOTPRINT] !== undefined) walk(o);
	}

	dispose(): void {
		this.mesh.removeFromParent();
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.mesh.dispose();
	}
}
