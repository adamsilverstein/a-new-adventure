import { InstancedMesh, Mesh, MeshStandardMaterial, Raycaster, Sphere, Vector3, type Camera, type Material, type Object3D } from 'three';

/** Opacity of a cut-away occluder. */
const CUT_OPACITY = 0.22;
/** A cut figure is a fighter, not scenery: with the heir drawn over it, it only has to show the ground behind. */
const FIGURE_OPACITY = 0.6;
/**
 * How far the heir is drawn towards the camera while a figure is cut, in depth steps: about 6 m
 * from the game camera, past the top of a raised club. Only the depth moves, so nothing shifts on screen.
 */
const LIFT_UNITS = -60000;
/** Scenery over a kneeling guardian nearly goes: a tree's ghost still fogs a brown body on brown earth. */
const BEHELD_OPACITY = 0.06;
/** Keep a mesh cut this long after it stops occluding, so walls don't flicker at edges. */
const HOLD_SECONDS = 0.2;
/** How far the camera moves before a beheld point is looked at again. */
const RECAST_METRES = 0.25;
/** Ignore small things (debris, coins, pots): they never hide the heir for long. */
const MIN_RADIUS = 0.75;

/** `beheld`: scenery in front of a kneeling guardian. */
type Kind = 'scenery' | 'figure' | 'rim' | 'beheld';

/** Part of a figure, body or outline: the heir is drawn over it. */
const ofFigure = (kind: Kind): boolean => kind === 'figure' || kind === 'rim';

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
 * meshes, and a hit on any of them fades every visible one, small ones too. An outline in
 * it with `userData.cutawayRim = true` keeps its full strength. While a figure is cut the
 * heir is drawn over it, not through it.
 *
 * `beheld` is a second thing to keep in sight, a kneeling guardian: scenery in front of it fades. The
 * guardian itself then stays solid unless it hides the heir head to foot, not for an antler across them.
 *
 * Opt out with `mesh.userData.noCutaway = true`. Instanced meshes (particles) and
 * small meshes (debris, pots, coins) are never raycast.
 */
export class Cutaway {
	private readonly ray = new Raycaster();
	private readonly dir = new Vector3();
	private readonly sphere = new Sphere();
	private readonly faded: Record<Kind, Map<Material, Material>> = { scenery: new Map(), figure: new Map(), rim: new Map(), beheld: new Map() };
	/** The heir's materials while drawn over a cut figure, with the offset each had before. */
	private readonly lifted = new Map<Material, { on: boolean; units: number }>();
	/** Cut meshes, with their original material and seconds left to hold. */
	private readonly cut = new Map<Mesh, { original: Material | Material[]; hold: number; kind: Kind }>();

	/** The beheld points last cast at; for each, where the camera was and what stood in the way. */
	private beheld: readonly Vector3[] = [];
	private views: { from: Vector3 | null; found: Mesh[] }[] = [];
	private next = 0;

	get count(): number {
		return this.cut.size;
	}

	names(): string[] {
		return [...this.cut.keys()].map((m) => m.name || m.uuid);
	}

	/** Cast from the camera to each target point; fade what's in the way. */
	update(scene: Object3D, camera: Camera, targets: Vector3[], exclude: Object3D | null, dt: number, beheld: readonly Vector3[] = []): void {
		scene.updateMatrixWorld();
		// Sprite.raycast reads the camera; without it any sprite in the scene throws.
		this.ray.camera = camera;
		// Only raycast meshes that could be cut, so particles and debris cost nothing.
		const candidates: Mesh[] = [];
		scene.traverseVisible((o) => {
			if (o instanceof Mesh && this.eligible(o, exclude)) candidates.push(o);
		});
		const hits = new Set<Mesh>();
		/** Those in front of what is beheld. */
		const over = new Set<Mesh>();
		const across = new Map<Object3D, number>();
		for (const target of targets) {
			const seen = new Set<Object3D>();
			for (const mesh of this.between(camera, target, candidates)) {
				const figure = beheld.length ? figureOf(mesh) : null;
				if (!figure) this.addWhole(mesh, hits);
				else if (!seen.has(figure)) {
					seen.add(figure);
					across.set(figure, (across.get(figure) ?? 0) + 1);
					if (across.get(figure) === targets.length) this.addWhole(mesh, hits);
				}
			}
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
				const kind: Kind = over.has(mesh) ? 'beheld' : figureOf(mesh) === null ? 'scenery' : mesh.userData.cutawayRim ? 'rim' : 'figure';
				this.cut.set(mesh, { original: mesh.material as Material | Material[], hold: HOLD_SECONDS, kind });
				mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => this.fade(m, kind)) : this.fade(mesh.material, kind);
			}
		}
		for (const [mesh, entry] of this.cut) {
			this.followGlow(entry.original, mesh.material, entry.kind === 'figure');
			if (hits.has(mesh)) continue;
			entry.hold -= dt;
			if (entry.hold <= 0 || !mesh.parent) this.restore(mesh);
		}
		if ([...this.cut.values()].some((c) => ofFigure(c.kind))) this.lift(exclude);
		else this.settle();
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
			view.found = this.between(camera, beheld[i]!, candidates.filter((m) => !figureOf(m)));
			this.next = i + 1;
			return;
		}
	}

	private between(camera: Camera, target: Vector3, candidates: Mesh[]): Mesh[] {
		this.dir.subVectors(target, camera.position);
		const far = this.dir.length();
		this.ray.set(camera.position, this.dir.normalize());
		this.ray.far = far - 0.3;
		return this.ray.intersectObjects(candidates, false).map((hit) => hit.object as Mesh);
	}

	restoreAll(): void {
		for (const mesh of [...this.cut.keys()]) this.restore(mesh);
		this.settle();
	}

	dispose(): void {
		this.restoreAll();
		for (const cache of Object.values(this.faded)) {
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

	/** Bring the heir's depth forward, so a cut figure's body and outline are never drawn over them. */
	private lift(heir: Object3D | null): void {
		heir?.traverse((o) => {
			if (!(o instanceof Mesh && o.material instanceof MeshStandardMaterial) || this.lifted.has(o.material)) return;
			const m = o.material;
			this.lifted.set(m, { on: m.polygonOffset, units: m.polygonOffsetUnits });
			m.polygonOffset = true;
			m.polygonOffsetUnits += LIFT_UNITS;
		});
	}

	private settle(): void {
		for (const [m, was] of this.lifted) {
			m.polygonOffset = was.on;
			m.polygonOffsetUnits = was.units;
		}
		this.lifted.clear();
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

	private fade(material: Material, kind: Kind): Material {
		const cache = this.faded[kind];
		let f = cache.get(material);
		if (!f) {
			f = material.clone();
			f.transparent = true;
			f.opacity = { scenery: CUT_OPACITY, figure: FIGURE_OPACITY, rim: 1, beheld: BEHELD_OPACITY }[kind];
			// A figure's near side hides its far side, so it stays one clean shape inside its outline.
			f.depthWrite = ofFigure(kind);
			cache.set(material, f);
		}
		return f;
	}
}
