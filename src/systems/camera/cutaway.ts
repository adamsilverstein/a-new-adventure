import { InstancedMesh, Mesh, MeshStandardMaterial, Raycaster, Sphere, Vector3, type Camera, type Material, type Object3D } from 'three';

/** Opacity of a cut-away occluder. */
const CUT_OPACITY = 0.22;
/** A cut figure is a fighter, not scenery: enough of it stays to read its pose and its tell. */
const FIGURE_OPACITY = 0.35;
/** Keep a mesh cut this long after it stops occluding, so walls don't flicker at edges. */
const HOLD_SECONDS = 0.2;
/** Ignore small things (debris, coins, pots): they never hide the heir for long. */
const MIN_RADIUS = 0.75;

const isTransparent = ({ material }: Mesh): boolean => (Array.isArray(material) ? material.some((m) => m.transparent) : material.transparent);

/** The root of the figure a mesh is part of, if it is part of one. */
function figureOf(mesh: Mesh): Object3D | null {
	let root: Object3D | null = mesh;
	while (root && !root.userData.cutawayWhole) root = root.parent;
	return root;
}

/**
 * Fades any mesh between the camera and the heir. Each cut mesh gets a
 * camera-owned translucent copy of its material, swapped back when it no
 * longer occludes, so shared world materials are never mutated.
 *
 * Set `userData.cutawayWhole = true` on the root of a figure made of several
 * meshes, and a hit on any of them fades every visible one, small ones too.
 *
 * Opt out with `mesh.userData.noCutaway = true`. Instanced meshes (particles) and
 * small meshes (debris, pots, coins) are never raycast.
 */
export class Cutaway {
	private readonly ray = new Raycaster();
	private readonly dir = new Vector3();
	private readonly sphere = new Sphere();
	private readonly faded = new Map<Material, Material>();
	private readonly fadedFigures = new Map<Material, Material>();
	/** Cut meshes, with their original material and seconds left to hold. */
	private readonly cut = new Map<Mesh, { original: Material | Material[]; hold: number; figure: boolean }>();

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
			for (const hit of this.ray.intersectObjects(candidates, false)) this.addWhole(hit.object as Mesh, hits);
		}

		for (const mesh of hits) {
			const entry = this.cut.get(mesh);
			if (entry) entry.hold = HOLD_SECONDS;
			else {
				const figure = figureOf(mesh) !== null;
				this.cut.set(mesh, { original: mesh.material as Material | Material[], hold: HOLD_SECONDS, figure });
				mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => this.fade(m, figure)) : this.fade(mesh.material, figure);
			}
		}
		for (const [mesh, entry] of this.cut) {
			this.followGlow(entry.original, mesh.material, entry.figure);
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
		for (const cache of [this.faded, this.fadedFigures]) {
			for (const m of cache.values()) m.dispose();
			cache.clear();
		}
	}

	/**
	 * A cut copy keeps up with its original's glow, so a tell or a hit flash still shows on a faded guardian.
	 * A figure's glow is raised by what the fade takes away, or the red tell is lost against the floor behind it.
	 */
	private followGlow(from: Material | Material[], to: Material | Material[], figure: boolean): void {
		if (Array.isArray(from) || Array.isArray(to)) return;
		if (!(from instanceof MeshStandardMaterial && to instanceof MeshStandardMaterial)) return;
		to.emissive.copy(from.emissive);
		to.emissiveIntensity = figure ? from.emissiveIntensity / FIGURE_OPACITY : from.emissiveIntensity;
	}

	/** The hit mesh, or all of the figure it belongs to. */
	private addWhole(mesh: Mesh, hits: Set<Mesh>): void {
		if (hits.has(mesh)) return;
		const root = figureOf(mesh);
		if (!root) return void hits.add(mesh);
		root.traverseVisible((o) => {
			if (o instanceof Mesh && !o.userData.noCutaway && (this.cut.has(o) || !isTransparent(o))) hits.add(o);
		});
	}

	private restore(mesh: Mesh): void {
		const entry = this.cut.get(mesh);
		if (!entry) return;
		mesh.material = entry.original;
		this.cut.delete(mesh);
	}

	private eligible(mesh: Mesh, exclude: Object3D | null): boolean {
		if (mesh instanceof InstancedMesh || mesh.userData.noCutaway) return false;
		if (!this.cut.has(mesh) && isTransparent(mesh)) return false;
		const geo = mesh.geometry;
		if (!geo.boundingSphere) geo.computeBoundingSphere();
		this.sphere.copy(geo.boundingSphere!).applyMatrix4(mesh.matrixWorld);
		if (this.sphere.radius < MIN_RADIUS) return false;
		for (let o: Object3D | null = mesh; o; o = o.parent) if (o === exclude) return false;
		return true;
	}

	private fade(material: Material, figure: boolean): Material {
		const cache = figure ? this.fadedFigures : this.faded;
		let f = cache.get(material);
		if (!f) {
			f = material.clone();
			f.transparent = true;
			f.opacity = figure ? FIGURE_OPACITY : CUT_OPACITY;
			// A figure's near side hides its far side, so it stays one clean shape inside its outline.
			f.depthWrite = figure;
			cache.set(material, f);
		}
		return f;
	}
}
