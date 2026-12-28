import { flameGeometry } from '@art/loot';
import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, SphereGeometry, type Vector3 } from 'three';

const CORE = new MeshBasicMaterial({ color: 0xfff1c0, vertexColors: true });
const GLOW = new MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false });
const sphere = new SphereGeometry(1, 14, 10);
const flame = flameGeometry();
const TRAIL = 5;

/** A bolt and its glow at no size: drawn on a room's first frames, so the first cast builds no shader. */
export function castWarmUp(): Group {
	const group = new Group();
	group.name = 'magic:warm-up';
	group.add(new Mesh(flame, CORE), new Mesh(sphere, GLOW));
	for (const mesh of group.children) {
		mesh.scale.setScalar(0);
		mesh.frustumCulled = false;
		mesh.userData.noCutaway = true;
	}
	group.visible = false;
	return group;
}

/** One Ember bolt: a white-hot flame, an orange halo and a short trail of embers. */
export class BoltView {
	readonly group = new Group();
	private readonly core = new Mesh(flame, CORE);
	private readonly trail: Mesh[] = [];
	private readonly history: Vector3[] = [];
	private age = 0;

	constructor(private readonly height: number) {
		this.group.name = 'magic:bolt';
		this.core.scale.setScalar(0.12);
		const glow = new Mesh(sphere, GLOW);
		glow.scale.setScalar(0.26);
		glow.name = 'glow';
		this.group.add(this.core, glow);
		for (let i = 0; i < TRAIL; i++) {
			const ember = new Mesh(sphere, GLOW);
			ember.scale.setScalar(0.16 * (1 - i / TRAIL));
			ember.visible = false;
			this.trail.push(ember);
		}
	}

	/** Trail meshes sit in world space, so add them to the scene next to `group`. */
	get embers(): Mesh[] {
		return this.trail;
	}

	/** At (x, z), flying along (dx, dz), `lift` metres above its usual height. */
	place(x: number, z: number, dx: number, dz: number, lift = 0): void {
		this.core.rotation.y = Math.atan2(dx, dz);
		this.group.position.set(x, this.height + lift, z);
		this.history.unshift(this.group.position.clone());
		if (this.history.length > TRAIL * 2) this.history.pop();
		this.trail.forEach((ember, i) => {
			const at = this.history[(i + 1) * 2 - 1];
			ember.visible = !!at;
			if (at) ember.position.copy(at);
		});
	}

	animate(realDt: number): void {
		this.age += realDt;
		const flicker = 1 + Math.sin(this.age * 40) * 0.12;
		this.group.getObjectByName('glow')!.scale.setScalar(0.26 * flicker);
	}
}

/** A quick orange flash where a bolt bursts. Returns false once it has faded. */
export class BurstView {
	readonly mesh = new Mesh(sphere, GLOW.clone());
	private age = 0;

	constructor(x: number, y: number, z: number, private readonly radius: number) {
		this.mesh.position.set(x, y, z);
		this.mesh.scale.setScalar(radius * 0.4);
	}

	animate(realDt: number): boolean {
		this.age += realDt;
		const k = Math.min(1, this.age / 0.25);
		this.mesh.scale.setScalar(this.radius * (0.4 + 0.8 * k));
		(this.mesh.material as MeshBasicMaterial).opacity = 0.7 * (1 - k);
		return k < 1;
	}

	dispose(): void {
		(this.mesh.material as MeshBasicMaterial).dispose();
	}
}
