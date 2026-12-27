import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { petalShape } from '@art/kit/foliage';

/**
 * Flowers that open outwards from a spot (#637): round a broken seal as its light runs over the ground, and
 * from where a slain stag lies.
 */
export interface Bloom {
	group: Group;
	/** `reach`: metres out the opening has got to; `sway` in seconds. */
	animate(reach: number, sway: number): void;
	/** Choose the places again, for a middle that has moved. */
	plant(allows: BloomOptions['allows']): void;
	dispose(): void;
}

export interface BloomOptions {
	/** Metres it spreads to, and how many try to grow there. */
	radius: number;
	count: number;
	/** Metres round the middle where none grow. */
	clear: number;
	/** Times their usual size. */
	size?: number;
	colours: readonly number[];
	/** Whether one may stand here, relative to the middle. */
	allows(x: number, z: number): boolean;
}

/** Metres of reach a flower takes to open. */
const OPENING = 1.3;

function flowerShape(): BufferGeometry {
	const position: number[] = [];
	const color: number[] = [];
	const tint = (hex: number) => new Color(hex).toArray() as number[];
	const tri = (points: number[], c: number[]) => {
		position.push(...points);
		color.push(...c, ...c, ...c);
	};
	const stem = tint(0x4f7a34);
	const h = 0.3;
	for (const [x, z] of [[0.012, 0], [0, 0.012]] as const) tri([-x, 0, -z, x, 0, z, 0, h, 0], stem);
	for (const s of [-1, 1]) tri([0, 0.05, 0, s * 0.1, 0.13, 0.05, s * 0.02, 0.11, 0.02], tint(0x6c9a42));
	const petals = petalShape(5);
	const p = petals.getAttribute('position');
	// White here, so each flower's own colour shows as it is.
	for (let i = 0; i < p.count; i++) {
		position.push(p.getX(i) * 1.1, h + p.getY(i) * 1.6, p.getZ(i) * 1.1);
		color.push(1, 1, 1);
	}
	petals.dispose();
	for (let i = 0; i < 4; i++) {
		const [a, b] = [(i / 4) * Math.PI * 2, ((i + 1) / 4) * Math.PI * 2];
		tri([0, h + 0.035, 0, Math.sin(a) * 0.03, h + 0.018, Math.cos(a) * 0.03, Math.sin(b) * 0.03, h + 0.018, Math.cos(b) * 0.03], [1, 0.72, 0.2]);
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(position, 3));
	g.setAttribute('color', new Float32BufferAttribute(color, 3));
	g.computeVertexNormals();
	return g;
}

const scatter = (i: number, k: number) => {
	const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
	return v - Math.floor(v);
};

export function createBloom({ radius, count, clear, size: scale = 1, colours, allows }: BloomOptions): Bloom {
	interface Spot {
		x: number;
		z: number;
		r: number;
		size: number;
		turn: number;
		lean: number;
	}
	let spots: Spot[] = [];
	const geometry = flowerShape();
	const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, side: DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.06 });
	const mesh = new InstancedMesh(geometry, material, count);
	mesh.name = 'guardian:bloom:mesh';
	mesh.frustumCulled = false;
	const colour = new Color();
	for (let i = 0; i < count; i++) mesh.setColorAt(i, colour.setHex(colours[Math.floor(scatter(i, 6) * colours.length)]!));
	const group = new Group();
	group.name = 'guardian:bloom';
	group.add(mesh);
	const at = new Matrix4();
	const turn = new Quaternion();
	const axis = new Vector3();
	const place = new Vector3();
	const size = new Vector3();
	function plant(may: BloomOptions['allows']): void {
		spots = [];
		for (let i = 0; i < count; i++) {
			// A golden-angle spiral shaken loose, thinning outwards.
			const r = clear + (radius - clear) * Math.pow((i + 0.5) / count, 0.62) + (scatter(i, 1) - 0.5) * 0.5;
			const a = i * 2.39996 + (scatter(i, 2) - 0.5) * 0.5;
			const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
			if (r < clear || !may(x, z)) continue;
			spots.push({ x, z, r, size: (0.8 + scatter(i, 3) * 0.7) * scale, turn: scatter(i, 4) * 6.28, lean: (scatter(i, 5) - 0.5) * 0.5 });
		}
		mesh.count = spots.length;
	}
	plant(allows);

	return {
		group,
		plant,
		animate(reach, sway) {
			spots.forEach((s, i) => {
				const k = Math.min(1, Math.max(0, (reach - s.r) / OPENING));
				// Up past its height and back.
				const grown = k === 0 ? 0 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
				axis.set(Math.sin(s.turn), 0, Math.cos(s.turn));
				turn.setFromAxisAngle(axis, s.lean + Math.sin(sway * 1.3 + s.x * 0.8 + s.z * 0.5) * 0.07);
				at.compose(place.set(s.x, 0, s.z), turn, size.setScalar(Math.max(0, grown) * s.size));
				mesh.setMatrixAt(i, at);
			});
			mesh.instanceMatrix.needsUpdate = true;
		},
		dispose() {
			geometry.dispose();
			material.dispose();
			mesh.dispose();
		},
	};
}
