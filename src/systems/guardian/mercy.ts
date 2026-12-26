import type { Vector3 } from 'three';
import { AdditiveBlending, BackSide, type BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, type Object3D } from 'three';

/**
 * How a guardian brought low is shown, whichever guardian it is: a pale gold outline that breathes,
 * where the fighting one is a steady blue, and a pool of light under it with motes rising out of it.
 */

/** prefers-reduced-motion: the light holds still. Set by guardian/. */
export const MERCY_MOTION = { still: false };

const GOLD = new Color(0xffcc66);
const PALE = new Color(0xfff2cc);
/** Seconds for one breath in and out. */
const BREATH = 3.6;
const MOTES = 14;
/** Frames the light and the outline are drawn at no size as the room opens and when the body changes, so the kneel itself builds no shader. */
const WARM_FRAMES = 4;

/** A disc of light, one across: brightest under the guardian, gone at the edge, with a thin bright rim just inside it. */
function poolGeometry(): BufferGeometry {
	const geo = new RingGeometry(0.02, 1, 48, 16);
	const pos = geo.getAttribute('position');
	const colour: number[] = [];
	const c = new Color();
	for (let i = 0; i < pos.count; i++) {
		const r = Math.hypot(pos.getX(i), pos.getY(i));
		const rim = Math.max(0, 1 - Math.abs(r - 0.86) / 0.05);
		c.copy(PALE).lerp(GOLD, Math.min(1, r * 1.2));
		colour.push(c.r, c.g, c.b, r < 1 ? Math.max(0.5 * (1 - r * r) ** 1.5, rim * 0.6) : 0);
	}
	geo.setAttribute('color', new Float32BufferAttribute(colour, 4));
	return geo;
}

const pool = poolGeometry();
const mote = new OctahedronGeometry(1, 0);

export interface Mercy {
	/** The light on the ground. Its owner puts it in the guardian's group. */
	light: Group;
	/** Hang a gold copy of every fighting outline under `root`. Call again when the body changes. */
	dress(root: Object3D): void;
	/** `on`: it kneels. `radius`: how far the pool reaches, metres. */
	animate(realDt: number, on: boolean, radius: number): void;
	/** 0..1, how far the light has come up: for warming the body with it. */
	glow(): number;
	dispose(): void;
}

export function createMercy(): Mercy {
	const light = new Group();
	light.name = 'guardian:mercy';
	light.visible = false;
	const poolMaterial = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending });
	const ground = new Mesh(pool, poolMaterial);
	ground.rotation.x = -Math.PI / 2;
	// Over the turf's bumps and the foot of the grass, or they break its rim.
	ground.position.y = 0.12;
	const moteMaterial = new MeshBasicMaterial({ color: 0xffeab0, transparent: true, opacity: 0.9, depthWrite: false });
	const motes = new InstancedMesh(mote, moteMaterial, MOTES);
	ground.frustumCulled = motes.frustumCulled = false;
	light.add(ground, motes);
	const edge = new MeshBasicMaterial({ color: GOLD, side: BackSide });
	let hulls: { gold: Mesh; size: Vector3 }[] = [];
	let clock = 0;
	let up = 0;
	let warm = WARM_FRAMES;
	const at = new Matrix4();

	return {
		light,
		dress(root) {
			// Its own meshes, not a new material on the fighting ones: camera/ holds on to a faded mesh's material.
			const found: Mesh[] = [];
			root.traverse((o) => void (o instanceof Mesh && o.material instanceof MeshBasicMaterial && o.material.side === BackSide && found.push(o)));
			hulls = found.map((o) => {
				const gold = new Mesh(o.geometry, edge);
				gold.name = 'guardian:mercy-outline';
				gold.scale.copy(o.scale);
				gold.renderOrder = o.renderOrder;
				gold.userData.cutawayRim = true;
				gold.visible = false;
				o.parent!.add(gold);
				return { gold, size: o.scale.clone() };
			});
			warm = WARM_FRAMES;
		},
		animate(realDt, on, radius) {
			if (!MERCY_MOTION.still) clock += realDt;
			up = on ? (MERCY_MOTION.still ? 1 : Math.min(1, up + realDt / 0.8)) : 0;
			const warming = !on && warm > 0;
			if (warming) warm--;
			light.visible = on || warming;
			light.scale.setScalar(warming ? 1e-4 : 1);
			// The fighting outline's shader may not fit it. The troll's stand-in body has normals and its kit body's
			// outlines have none, and three.js keeps a material on the shader its first mesh needed.
			for (const { gold, size } of hulls) {
				gold.visible = on || warming;
				gold.frustumCulled = !warming;
				gold.scale.copy(size).multiplyScalar(warming ? 1e-4 : 1);
			}
			if (!on) return;
			const breath = 0.5 - 0.5 * Math.cos((clock / BREATH) * Math.PI * 2);
			edge.color.copy(GOLD).lerp(PALE, breath);
			poolMaterial.opacity = up * (0.72 + 0.28 * breath);
			ground.scale.setScalar(radius * (0.7 + 0.3 * up) * (1 + 0.025 * breath));
			for (let i = 0; i < MOTES; i++) {
				// Each climbs from its own spot in the pool, growing in and dying away.
				const life = (clock * (0.1 + 0.03 * ((i * 0.37) % 1)) + i * 0.618) % 1;
				const a = i * 2.4 + clock * 0.12;
				const r = radius * (0.3 + 0.5 * ((i * 0.55) % 1));
				const size = 0.055 * Math.sin(life * Math.PI) * up;
				at.makeScale(size, size, size).setPosition(Math.cos(a) * r, 0.2 + life * 2.6, Math.sin(a) * r);
				motes.setMatrixAt(i, at);
			}
			motes.instanceMatrix.needsUpdate = true;
		},
		glow: () => up,
		dispose() {
			poolMaterial.dispose();
			moteMaterial.dispose();
			edge.dispose();
			motes.dispose();
		},
	};
}
