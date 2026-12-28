import { BufferAttribute, BufferGeometry, type Camera, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';

const DROPS = 500;
const RINGS = 110;
/** What it falls in, round where the camera looks. Low enough to stay well clear of the lens. */
const BOX = { w: 30, h: 8, d: 24 };
/** Metres a second down, and sideways with the wind. */
const FALL = 17;
const WIND = 2.2;
/** Half a drop's width. */
const THIN = 0.013;
const DROP_OPACITY = 0.6;
const RING_OPACITY = 0.32;
/** Frames drawn at boot with nothing in them, so the shaders are ready before the first wet life. */
const WARM = 2;

const rand = (n: number) => {
	const s = Math.sin(n * 127.1) * 43758.5453;
	return s - Math.floor(s);
};
/** `v` moved by whole boxes of `size` to lie round `middle`: the rain stays put in the world while the camera moves. */
const round = (v: number, middle: number, size: number) => middle + (((((v - middle) / size + 0.5) % 1) + 1) % 1) * size - size / 2;

/** Falling rain and the rings where it lands (#804). Two draws. */
export class Rain {
	readonly group = new Group();
	private readonly corners = new Float32Array(DROPS * 12);
	private readonly drops: Mesh<BufferGeometry, MeshBasicMaterial>;
	private readonly rings: InstancedMesh<RingGeometry, MeshBasicMaterial>;
	private readonly at = new Matrix4();
	private readonly look = new Vector3();
	private time = 0;
	private warm = WARM;

	constructor() {
		const strips = new BufferGeometry();
		strips.setAttribute('position', new BufferAttribute(this.corners, 3).setUsage(DynamicDrawUsage));
		strips.setIndex(Array.from({ length: DROPS }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
		const water = { transparent: true, depthWrite: false, fog: false };
		this.drops = new Mesh(strips, new MeshBasicMaterial({ ...water, color: new Color(0xc8dcf0), side: DoubleSide, forceSinglePass: true }));
		this.rings = new InstancedMesh(new RingGeometry(0.8, 1, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ ...water, color: new Color(0xb8d0e4) }), RINGS);
		for (const o of [this.drops, this.rings]) {
			o.frustumCulled = false;
			o.userData.noCutaway = true;
			this.group.add(o);
		}
		this.group.name = 'rain';
	}

	/** `strength`: 0 is a dry sky and draws nothing, 1 the whole of it. */
	draw(camera: Camera, dt: number, strength: number): void {
		this.group.visible = strength > 0 || this.warm > 0;
		if (!this.group.visible) return;
		this.warm--;
		this.drops.material.opacity = DROP_OPACITY * strength;
		this.rings.material.opacity = RING_OPACITY * strength;
		if (strength <= 0) return;
		this.time += dt;
		camera.getWorldDirection(this.look);
		const far = camera.position.y / -this.look.y;
		const x0 = camera.position.x + this.look.x * far;
		const z0 = camera.position.z + this.look.z * far;
		const [rx, rz] = [-this.look.z * THIN, this.look.x * THIN];
		for (let i = 0; i < DROPS; i++) {
			const y = BOX.h - ((this.time * FALL * (0.85 + rand(i + 0.3) * 0.3) + rand(i) * BOX.h) % BOX.h);
			const x = round(rand(i + 1000) * BOX.w + (y / FALL) * WIND, x0, BOX.w);
			const z = round(rand(i + 2000) * BOX.d, z0, BOX.d);
			const long = 0.55 + rand(i + 5) * 0.4;
			const top = x + (WIND / FALL) * long;
			this.corners.set([x - rx, y, z - rz, x + rx, y, z + rz, top - rx, y + long, z - rz, top + rx, y + long, z + rz], i * 12);
		}
		this.drops.geometry.getAttribute('position').needsUpdate = true;
		for (let i = 0; i < RINGS; i++) {
			const beat = this.time * 2.4 + rand(i + 7);
			const n = Math.floor(beat);
			const r = 0.04 + (beat - n) * 0.14;
			this.at.makeScale(r, 1, r).setPosition(round(rand(i * 13 + n * 7.7) * BOX.w, x0, BOX.w), 0.04, round(rand(i * 29 + n * 3.1) * BOX.d, z0, BOX.d));
			this.rings.setMatrixAt(i, this.at);
		}
		this.rings.instanceMatrix.needsUpdate = true;
	}

	dispose(): void {
		this.group.removeFromParent();
		for (const o of [this.drops, this.rings]) {
			o.geometry.dispose();
			o.material.dispose();
		}
		this.rings.dispose();
	}
}
