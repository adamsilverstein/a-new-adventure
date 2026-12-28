import { BufferAttribute, BufferGeometry, Color, type Camera, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';

const DROPS = 500;
const RINGS = 110;
const BOX = { w: 30, h: 8, d: 24 };
const FALL = 17;
const LEAN = 2.2;
/** Half a drop's width, metres. */
const THIN = 0.013;
const rand = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Falling rain round what the camera looks at, and rings where it lands. Two draws. */
export class Rain {
	readonly group = new Group();
	private readonly at = new Float32Array(DROPS * 12);
	private readonly line = new BufferAttribute(this.at, 3);
	private readonly rings: InstancedMesh;
	private readonly m = new Matrix4();
	private time = 0;
	private readonly look = new Vector3();
	constructor() {
		const g = new BufferGeometry();
		g.setAttribute('position', this.line);
		g.setIndex(Array.from({ length: DROPS }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
		const drops = new Mesh(g, new MeshBasicMaterial({ color: new Color(0xc8dcf0), transparent: true, opacity: 0.6, depthWrite: false, fog: false, side: DoubleSide }));
		const ring = new RingGeometry(0.8, 1, 10);
		ring.rotateX(-Math.PI / 2);
		this.rings = new InstancedMesh(ring, new MeshBasicMaterial({ color: new Color(0xb8d0e4), transparent: true, opacity: 0.32, depthWrite: false, fog: false }), RINGS);
		for (const o of [drops, this.rings]) { o.frustumCulled = false; o.userData.noCutaway = true; this.group.add(o); }
		this.group.name = 'rain';
	}
	update(camera: Camera, dt: number): void {
		this.time += dt;
		camera.getWorldDirection(this.look);
		const t = camera.position.y / -this.look.y;
		const rx = -this.look.z * THIN, rz = this.look.x * THIN;
		const cx = camera.position.x + this.look.x * t, cz = camera.position.z + this.look.z * t;
		const wrap = (v: number, c: number, s: number) => c + ((((v - c) / s + 0.5) % 1) + 1) % 1 * s - s / 2;
		for (let i = 0; i < DROPS; i++) {
			const speed = FALL * (0.85 + rand(i + 0.3) * 0.3);
			const y = BOX.h - ((this.time * speed + rand(i) * BOX.h) % BOX.h);
			const x = wrap(rand(i + 1000) * BOX.w - (y / FALL) * -LEAN, cx, BOX.w), z = wrap(rand(i + 2000) * BOX.d, cz, BOX.d);
			const long = 0.55 + rand(i + 5) * 0.4;
			const x1 = x + (LEAN / FALL) * long;
			this.at.set([x - rx, y, z - rz, x + rx, y, z + rz, x1 - rx, y + long, z - rz, x1 + rx, y + long, z + rz], i * 12);
		}
		this.line.needsUpdate = true;
		for (let i = 0; i < RINGS; i++) {
			const k = this.time * 2.4 + rand(i + 7), n = Math.floor(k), f = k - n, r = 0.04 + f * 0.14;
			this.m.makeScale(r, 1, r).setPosition(wrap(rand(i * 13 + n * 7.7) * BOX.w, cx, BOX.w), 0.04, wrap(rand(i * 29 + n * 3.1) * BOX.d, cz, BOX.d));
			this.rings.setMatrixAt(i, this.m);
		}
		this.rings.instanceMatrix.needsUpdate = true;
	}
}
