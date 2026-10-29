import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, PointLight, SphereGeometry } from 'three';

const CORE = new MeshBasicMaterial({ color: 0xfff1c0 });
const GLOW = new MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false });
const sphere = new SphereGeometry(1, 14, 10);
const TRAIL = 5;

/** One Ember bolt: a white-hot core, an orange halo and a short trail of embers. */
export class BoltView {
	readonly group = new Group();
	private readonly trail: Mesh[] = [];
	private readonly history: { x: number; z: number }[] = [];
	private age = 0;

	constructor(private readonly height: number) {
		this.group.name = 'magic:bolt';
		const core = new Mesh(sphere, CORE);
		core.scale.setScalar(0.12);
		const glow = new Mesh(sphere, GLOW);
		glow.scale.setScalar(0.26);
		glow.name = 'glow';
		this.group.add(core, glow);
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

	place(x: number, z: number): void {
		this.group.position.set(x, this.height, z);
		this.history.unshift({ x, z });
		if (this.history.length > TRAIL * 2) this.history.pop();
		this.trail.forEach((ember, i) => {
			const at = this.history[(i + 1) * 2 - 1];
			ember.visible = !!at;
			if (at) ember.position.set(at.x, this.height, at.z);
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

/**
 * One light shared by every bolt, always in the scene at zero intensity when
 * idle, so a cast never changes the light count and forces a shader recompile.
 */
export function boltLight(): PointLight {
	const light = new PointLight(0xff8a30, 0, 5, 2);
	light.name = 'magic:light';
	return light;
}
