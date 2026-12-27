import { BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';

/** Birds put up by a breaking seal (#637): white ones, out of the trees as its light gets to them, and away. */
export interface Flock {
	mesh: InstancedMesh;
	/** `s`: seconds since the light broke out, or null for none about. */
	animate(s: number | null): void;
	dispose(): void;
}

const COUNT = 11;
/** Seconds one is in sight. */
const LASTS = 3.4;

/** Wings raised in a V: scaled upright from 1 to -1, they beat. */
function birdShape(): BufferGeometry {
	const position: number[] = [];
	const tri = (...p: number[]) => position.push(...p);
	for (const s of [-1, 1]) {
		tri(0, 0, 0.12, s * 0.26, 0.17, 0.02, 0, 0, -0.1);
		tri(s * 0.26, 0.17, 0.02, s * 0.5, 0.2, -0.16, 0, 0, -0.1);
		tri(0, 0.02, 0.26, s * 0.05, 0, 0.02, 0, -0.03, -0.22);
	}
	tri(-0.07, 0, -0.34, 0.07, 0, -0.34, 0, 0, -0.14);
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(position, 3));
	g.computeVertexNormals();
	return g;
}

const scatter = (i: number, k: number) => {
	const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453;
	return v - Math.floor(v);
};

/** `speed`: how fast the light runs out, metres a second. */
export function createFlock(speed: number): Flock {
	const geometry = birdShape();
	const material = new MeshStandardMaterial({ color: 0xf7f1e2, emissive: 0xffe7b8, emissiveIntensity: 0.35, roughness: 0.9, flatShading: true, side: DoubleSide });
	const mesh = new InstancedMesh(geometry, material, COUNT);
	mesh.name = 'guardian:flock';
	mesh.frustumCulled = false;
	const birds = Array.from({ length: COUNT }, (_, i) => {
		// Both sides of the stone and behind it, in threes and fours.
		const side = i % 2 ? 1 : -1;
		const from = new Vector3(side * (2.6 + scatter(i, 1) * 3.4), 1.6 + scatter(i, 2) * 1.4, -1.4 - scatter(i, 3) * 2.6);
		const way = new Vector3(side * (0.5 + scatter(i, 4) * 0.9), 0.75 + scatter(i, 5) * 0.4, 0.5 - scatter(i, 6) * 1.1).normalize();
		return { from, way, after: Math.hypot(from.x, from.z) / speed + scatter(i, 7) * 0.45, pace: 2.6 + scatter(i, 8) * 1.4, beat: 15 + scatter(i, 9) * 5, bend: (scatter(i, 10) - 0.5) * 1.6 };
	});
	const at = new Matrix4();
	const place = new Vector3();
	const ahead = new Vector3();
	const up = new Vector3(0, 1, 0);
	const turn = new Quaternion();
	const size = new Vector3();
	const look = new Matrix4();
	const origin = new Vector3();

	return {
		mesh,
		animate(s) {
			birds.forEach((b, i) => {
				const t = s === null ? -1 : s - b.after;
				const seen = t > 0 && t < LASTS;
				// A burst off the branch, easing into flight, bending as it goes.
				const run = seen ? b.pace * (t + 0.35 * (1 - Math.exp(-t * 5))) : 0;
				place.copy(b.from).addScaledVector(b.way, run);
				place.z += b.bend * run * run * 0.04;
				ahead.set(b.way.x, b.way.y * 0.35, b.way.z + b.bend * run * 0.08);
				turn.setFromRotationMatrix(look.lookAt(ahead, origin, up));
				const k = seen ? Math.min(1, t * 6, (LASTS - t) * 2) : 0;
				// Three strong beats, then a glide between them.
				const flap = Math.cos(t * b.beat) * (Math.sin(t * 2.1 + i) > 0.75 ? 0.25 : 1);
				mesh.setMatrixAt(i, at.compose(place, turn, size.set(k, k * flap || 1e-4, k)));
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
