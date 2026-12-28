import { Box3, Group, InstancedMesh, Line3, Mesh, MeshStandardMaterial, Raycaster, Sphere, Vector3, type BufferGeometry, type Camera, type Material, type Object3D } from 'three';
import { blocks } from './blocks';

/** Opacity of a cut-away occluder. */
const CUT_OPACITY = 0.22;
/** Scenery over a kneeling guardian nearly goes: a tree's ghost still fogs a brown body on brown earth. */
const BEHELD_OPACITY = 0.06;
/** Keep scenery cut this long after it stops occluding, so walls don't flicker at edges. */
const HOLD_SECONDS = 0.3;
/** How far the camera moves before a beheld point is looked at again. */
const RECAST_METRES = 0.25;
/** Ignore small things (debris, coins, pots): they never hide the heir for long. */
const MIN_RADIUS = 0.75;
/** A figure this near the line from the camera to the heir's middle may hide some of them, metres. */
const HEIR_REACH = 1;
/** Scenery no higher than this hides only legs: a chest or a crate stays solid as the heir comes up behind it. */
const LEGS = 1.3;

/** Points round the heir that scenery fades for, and those just past them that keep it faded. */
export interface Edges {
	rim: readonly Vector3[];
	past: readonly Vector3[];
}

/** `beheld`: scenery in front of a kneeling guardian. */
type Kind = 'scenery' | 'beheld';

const isTransparent = ({ material }: Mesh): boolean => (Array.isArray(material) ? material.some((m) => m.transparent) : material.transparent);

/**
 * Fades any mesh between the camera and the heir. Each cut mesh gets a
 * camera-owned translucent copy of its material, swapped back when it no
 * longer occludes, so shared world materials are never mutated.
 *
 * A figure, with `userData.figure = true` on its root, never fades: a guardian that went see-through as
 * the two circled seemed to blink (#819). While one may hide the heir (`figureOver`) player/ shows their
 * outline through it.
 *
 * `beheld` is a second thing to keep in sight, a kneeling guardian: scenery in front of it fades.
 *
 * `userData.cutawayWithParent = true` on a mesh that stands on another, like a nest on a roof: it fades with the
 * one below, or by itself when only it is in the way.
 *
 * Opt out with `mesh.userData.noCutaway = true`. Instanced meshes (particles) and
 * small meshes (debris, pots, coins) are never raycast.
 */
export class Cutaway {
	private readonly ray = new Raycaster();
	private readonly dir = new Vector3();
	private readonly sphere = new Sphere();
	private readonly sight = new Line3();
	private readonly box = new Box3();
	private readonly faded: Record<Kind, Map<Material, Material>> = { scenery: new Map(), beheld: new Map() };
	/** Cut meshes, with their original material and seconds left to hold. */
	private readonly cut = new Map<Mesh, { original: Material | Material[]; hold: number; kind: Kind }>();

	/** The beheld points last cast at; for each, where the camera was and what stood in the way. */
	private beheld: readonly Vector3[] = [];
	private views: { from: Vector3 | null; found: Mesh[] }[] = [];
	private next = 0;

	get count(): number {
		return this.cut.size;
	}

	/** Whether a figure stands near enough to the line from the camera to the heir to hide some of them. */
	figureOver = false;

	names(): string[] {
		return [...this.cut.keys()].map((m) => m.name || m.uuid);
	}

	/**
	 * Cast from the camera to each target point; fade what's in the way. `steady`, for a shot of a figure going
	 * down: scenery once cut stays cut, or a post would come back across the lens.
	 * `edges` are the heir's shins and sides: low scenery stays solid for them.
	 */
	update(scene: Object3D, camera: Camera, targets: Vector3[], exclude: Object3D | null, dt: number, beheld: readonly Vector3[] = [], steady = false, edges: Edges | null = null): void {
		scene.updateMatrixWorld();
		// Sprite.raycast reads the camera; without it any sprite in the scene throws.
		this.ray.camera = camera;
		// Only raycast meshes that could be cut, so particles and debris cost nothing.
		const candidates: Mesh[] = [];
		const middle = targets.length ? targets.reduce((sum, t) => sum.add(t), new Vector3()).divideScalar(targets.length) : null;
		if (middle) this.sight.set(camera.position, middle);
		this.figureOver = false;
		const gather = (o: Object3D, inFigure: boolean): void => {
			if (!o.visible) return;
			const figure = inFigure || o.userData.figure === true;
			if (o instanceof Mesh && this.eligible(o, exclude)) {
				if (!figure) candidates.push(o);
				// eligible() has left its bounds in `sphere`.
				else if (middle && this.sight.closestPointToPoint(this.sphere.center, true, this.dir).distanceTo(this.sphere.center) < this.sphere.radius + HEIR_REACH) this.figureOver = true;
			}
			for (const child of o.children) gather(child, figure);
		};
		gather(scene, false);
		const hits = new Set<Mesh>();
		/** Those in front of what is beheld. */
		const over = new Set<Mesh>();
		for (const target of targets) for (const mesh of this.between(camera, target, candidates)) this.addWhole(mesh, hits);
		if (edges) {
			// Whatever a line has found already needs no other.
			const scenery = candidates.filter((m) => !hits.has(m));
			for (const target of edges.rim) for (const mesh of this.between(camera, target, scenery)) if (this.topOf(mesh) > LEGS) this.addWhole(mesh, hits);
			const faded = scenery.filter((m) => this.cut.has(m) && !hits.has(m));
			if (faded.length) for (const target of edges.past) for (const mesh of this.between(camera, target, faded)) this.addWhole(mesh, hits);
		}
		if (beheld.length) {
			this.behold(camera, beheld, candidates);
			for (const { found } of this.views) {
				for (const mesh of found) {
					if (!mesh.parent) continue;
					hits.add(mesh);
					over.add(mesh);
				}
			}
		}

		for (const mesh of hits) {
			const entry = this.cut.get(mesh);
			// Already cut for the heir, and now in front of the guardian too: start again, fainter.
			if (entry && over.has(mesh) && entry.kind !== 'beheld') this.restore(mesh);
			else if (entry) entry.hold = HOLD_SECONDS;
			if (!this.cut.has(mesh)) {
				const kind: Kind = over.has(mesh) ? 'beheld' : 'scenery';
				this.cut.set(mesh, { original: mesh.material as Material | Material[], hold: HOLD_SECONDS, kind });
				mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => this.fade(m, kind)) : this.fade(mesh.material, kind);
			}
		}
		for (const [mesh, entry] of this.cut) {
			this.followGlow(entry.original, mesh.material);
			if (hits.has(mesh) || (steady && mesh.parent)) continue;
			entry.hold -= dt;
			if (entry.hold <= 0 || !mesh.parent) this.restore(mesh);
		}
	}

	/**
	 * What is in front of each beheld point. A ray through a whole room is slow (over 1 ms in the river's) and a
	 * kneeling guardian keeps still, so this casts one a frame at most, and none once the camera has settled.
	 */
	private behold(camera: Camera, beheld: readonly Vector3[], candidates: Mesh[]): void {
		if (this.beheld !== beheld) {
			this.beheld = beheld;
			this.views = beheld.map(() => ({ from: null, found: [] }));
			this.next = 0;
		}
		for (let n = 0; n < beheld.length; n++) {
			const i = (this.next + n) % beheld.length;
			const view = this.views[i]!;
			if (view.from && view.from.distanceTo(camera.position) < RECAST_METRES) continue;
			view.from = camera.position.clone();
			view.found = this.between(camera, beheld[i]!, candidates);
			this.next = i + 1;
			return;
		}
	}

	private between(camera: Camera, target: Vector3, candidates: Mesh[]): Mesh[] {
		this.dir.subVectors(target, camera.position);
		const far = this.dir.length();
		this.ray.set(camera.position, this.dir.normalize());
		this.ray.far = far - 0.3;
		return candidates.filter((mesh) => blocks(this.ray, mesh));
	}

	/**
	 * Every see-through copy the scene could need, each on a mesh of no size: drawn on a room's first frames, so the
	 * first wall to fade builds no shader (#604). Things too small to be cut are in it too, as another
	 * system's own warm-up shapes are of no size either, and stand for enemies yet to come.
	 */
	warmUp(scene: Object3D, exclude: Object3D | null): Group {
		const group = new Group();
		group.name = 'camera:warm-up';
		const done = new Set<string>();
		const add = (o: Object3D) => {
			if (o === exclude || o.userData.figure) return;
			for (const child of o.children) add(child);
			if (!(o instanceof Mesh) || o instanceof InstancedMesh || o.userData.noCutaway || isTransparent(o)) return;
			const materials = [o.material as Material | Material[]].flat();
			// One material can need two shaders: with and without alpha in a shape's vertex colours, for one.
			const shape = Object.entries((o.geometry as BufferGeometry).attributes).map(([name, a]) => name + a.itemSize);
			const key = [...materials.map((m) => m.uuid), ...shape].join();
			if (done.has(key)) return;
			done.add(key);
			const mesh = o.clone(false) as Mesh;
			mesh.material = Array.isArray(o.material) ? materials.map((m) => this.fade(m, 'scenery')) : this.fade(materials[0]!, 'scenery');
			mesh.name = '';
			mesh.visible = true;
			mesh.castShadow = mesh.frustumCulled = false;
			mesh.userData = { noCutaway: true };
			mesh.position.set(0, 0, 0);
			mesh.scale.setScalar(0);
			group.add(mesh);
		};
		add(scene);
		return group;
	}

	restoreAll(): void {
		for (const mesh of [...this.cut.keys()]) this.restore(mesh);
	}

	dispose(): void {
		this.restoreAll();
		for (const cache of Object.values(this.faded)) {
			for (const m of cache.values()) m.dispose();
			cache.clear();
		}
	}

	/** A cut copy keeps up with its original's glow, so a flash still shows on what has faded. */
	private followGlow(from: Material | Material[], to: Material | Material[]): void {
		if (Array.isArray(from) || Array.isArray(to)) return;
		if (!(from instanceof MeshStandardMaterial && to instanceof MeshStandardMaterial)) return;
		to.emissive.copy(from.emissive);
		to.emissiveIntensity = from.emissiveIntensity;
	}

	private topOf(mesh: Mesh): number {
		if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
		return this.box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld).max.y;
	}

	/** The hit mesh with what stands on it. */
	private addWhole(mesh: Mesh, hits: Set<Mesh>): void {
		if (hits.has(mesh)) return;
		hits.add(mesh);
		for (const child of mesh.children) if (child instanceof Mesh && child.userData.cutawayWithParent) hits.add(child);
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

	private fade(material: Material, kind: Kind): Material {
		const cache = this.faded[kind];
		let f = cache.get(material);
		if (!f) {
			f = material.clone();
			f.transparent = true;
			f.opacity = { scenery: CUT_OPACITY, beheld: BEHELD_OPACITY }[kind];
			f.depthWrite = false;
			cache.set(material, f);
		}
		return f;
	}
}
