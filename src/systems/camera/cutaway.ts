import { InstancedMesh, Mesh, Raycaster, Sphere, Vector3, type Camera, type Material, type Object3D } from 'three';

/** Opacity of a cut-away occluder. */
const CUT_OPACITY = 0.22;
/** Keep a mesh cut this long after it stops occluding, so walls don't flicker at edges. */
const HOLD_SECONDS = 0.2;
/** Ignore small things (debris, coins, pots): they never hide the heir for long. */
const MIN_RADIUS = 0.75;

/**
 * Fades any mesh between the camera and the heir. Each cut mesh gets a
 * camera-owned translucent copy of its material, swapped back when it no
 * longer occludes, so shared world materials are never mutated.
 *
 * Opt out with `mesh.userData.noCutaway = true`. Instanced meshes (particles) and
 * small meshes (debris, pots, coins) are never raycast.
 */
export class Cutaway {
	private readonly ray = new Raycaster();
	private readonly dir = new Vector3();
	private readonly sphere = new Sphere();
	private readonly faded = new Map<Material, Material>();
	/** Cut meshes, with their original material and seconds left to hold. */
	private readonly cut = new Map<Mesh, { original: Material | Material[]; hold: number }>();

	get count(): number {
		return this.cut.size;
	}

	names(): string[] {
		return [...this.cut.keys()].map((m) => m.name || m.uuid);
	}

	/** Cast from the camera to each target point; fade what's in the way. */
	update(scene: Object3D, camera: Camera, targets: Vector3[], exclude: Object3D | null, dt: number): void {
		scene.updateMatrixWorld();
		// Sprite.raycast reads the camera; without it any sprite in the scene throws.
		this.ray.camera = camera;
		// Only raycast meshes that could be cut, so particles and debris cost nothing.
		const candidates: Mesh[] = [];
		scene.traverseVisible((o) => {
			if (o instanceof Mesh && this.eligible(o, exclude)) candidates.push(o);
		});
		const hits = new Set<Mesh>();
		for (const target of targets) {
			this.dir.subVectors(target, camera.position);
			const far = this.dir.length();
			this.ray.set(camera.position, this.dir.normalize());
			this.ray.far = far - 0.3;
			for (const hit of this.ray.intersectObjects(candidates, false)) hits.add(hit.object as Mesh);
		}

		for (const mesh of hits) {
			const entry = this.cut.get(mesh);
			if (entry) entry.hold = HOLD_SECONDS;
			else {
				this.cut.set(mesh, { original: mesh.material as Material | Material[], hold: HOLD_SECONDS });
				mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => this.fade(m)) : this.fade(mesh.material);
			}
		}
		for (const [mesh, entry] of this.cut) {
			if (hits.has(mesh)) continue;
			entry.hold -= dt;
			if (entry.hold <= 0 || !mesh.parent) this.restore(mesh);
		}
	}

	restoreAll(): void {
		for (const mesh of [...this.cut.keys()]) this.restore(mesh);
	}

	dispose(): void {
		this.restoreAll();
		for (const m of this.faded.values()) m.dispose();
		this.faded.clear();
	}

	private restore(mesh: Mesh): void {
		const entry = this.cut.get(mesh);
		if (!entry) return;
		mesh.material = entry.original;
		this.cut.delete(mesh);
	}

	private eligible(mesh: Mesh, exclude: Object3D | null): boolean {
		if (mesh instanceof InstancedMesh || mesh.userData.noCutaway) return false;
		if (!this.cut.has(mesh)) {
			const mat = mesh.material;
			if (Array.isArray(mat) ? mat.some((m) => m.transparent) : mat.transparent) return false;
		}
		const geo = mesh.geometry;
		if (!geo.boundingSphere) geo.computeBoundingSphere();
		this.sphere.copy(geo.boundingSphere!).applyMatrix4(mesh.matrixWorld);
		if (this.sphere.radius < MIN_RADIUS) return false;
		for (let o: Object3D | null = mesh; o; o = o.parent) if (o === exclude) return false;
		return true;
	}

	private fade(material: Material): Material {
		let f = this.faded.get(material);
		if (!f) {
			f = material.clone();
			f.transparent = true;
			f.opacity = CUT_OPACITY;
			f.depthWrite = false;
			this.faded.set(material, f);
		}
		return f;
	}
}
