import { atmosphereKey, joinAtmosphere } from '../../../look/atmosphere';
import type { Rng } from '@core/rng';
import { type BufferGeometry, Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { Parts } from '../../parts';
import { Faces, type Point } from '../joinery';

const TINTS = [0xffffff, 0xd8ecff, 0xf0ffe4, 0xffe2c4, 0xffd27a].map((c) => new Color(c));

/** A river fish on its side in the mud, half a metre long, its nose to +z: silver flank up, dark back, a round eye. */
export function fishShape(): BufferGeometry {
	const p = new Parts(9);
	// [along, half height, half thickness]
	const ribs: [number, number, number][] = [[0.3, 0.015, 0.02], [0.23, 0.065, 0.045], [0.1, 0.11, 0.065], [-0.05, 0.1, 0.055], [-0.18, 0.05, 0.03], [-0.25, 0.028, 0.015]];
	const ring = ([z, h, t]: [number, number, number]): Point[] => [[-h, 0, z], [-h * 0.5, t, z], [h * 0.45, t, z], [h, 0, z], [h * 0.45, -t, z], [-h * 0.5, -t, z]];
	const paint = [0xb8d0d0, 0xe6f0e8, 0x4c7480, 0x35545f, 0x8fa8a4, 0xc8d6cc];
	for (let side = 0; side < 6; side++) {
		const f = new Faces();
		for (let i = 0; i < ribs.length - 1; i++) {
			const [a, b] = [ring(ribs[i]!), ring(ribs[i + 1]!)];
			const n = (side + 1) % 6;
			f.outward(a[side]!, a[n]!, b[n]!, b[side]!, [0, 0, (ribs[i]![0] + ribs[i + 1]![0]) / 2]);
		}
		p.add(f.build(), { color: paint[side]!, tint: 0.14 });
	}
	const fins = new Faces();
	const thin = 0.008;
	const fin = (a: Point, b: Point, c: Point) => {
		const up = (q: Point): Point => [q[0], q[1] + thin, q[2]];
		const down = (q: Point): Point => [q[0], q[1] - thin, q[2]];
		fins.point(up(a), up(b), up(c), [0, -1, 0]).point(down(a), down(b), down(c), [0, 1, 0]);
	};
	fin([0, 0, -0.23], [-0.15, 0, -0.42], [0, 0, -0.33]);
	fin([0, 0, -0.23], [0, 0, -0.33], [0.15, 0, -0.42]);
	fin([0.09, 0, 0.12], [0.19, 0, -0.06], [0.08, 0, -0.1]);
	fin([-0.09, 0, 0.08], [-0.16, 0, -0.03], [-0.08, 0, -0.04]);
	p.add(fins.build(), { color: 0xd07a4a, tint: 0.15 });
	const eye = new Faces().quad([-0.012, 0.062, 0.2], [0.03, 0.062, 0.2], [0.03, 0.062, 0.16], [-0.012, 0.062, 0.16]);
	p.add(eye.build(), { color: 0x10141a, tint: 0 });
	const { geometry } = p.build('ebb:fish');
	return geometry;
}

interface Fish {
	at: Vector3;
	v: Vector3;
	yaw: number;
	roll: number;
	spin: number;
	/** Seconds to its next flop. */
	wait: number;
	size: number;
	/** Off the ground. */
	up: boolean;
	gone: boolean;
}

/** The river's fish, left lying when it goes. */
export interface Shoal {
	mesh: InstancedMesh;
	/** Strand them at these spots. */
	strand(spots: readonly { x: number; z: number }[]): void;
	/** `shown`: whether the water is off this spot yet. `heir`: one who comes close makes them jump. */
	update(dt: number, floor: (x: number, z: number) => number, shown: (x: number, z: number) => boolean, heir: { x: number; z: number } | null, still: boolean): void;
	/** The wave has reached x: whatever it takes goes leaping out of its crest. */
	sweep(taken: (x: number, z: number) => boolean, v: Vector3, lift: number): void;
	clear(): void;
	dispose(): void;
}

export const FISH = 12;

export function createShoal(rng: Rng): Shoal {
	const time = { value: 0 };
	const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.3, emissive: 0x20282a });
	material.onBeforeCompile = (shader) => {
		joinAtmosphere(material, shader);
		shader.uniforms.flopTime = time;
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float flopTime;\nattribute float flop;').replace(
			'#include <begin_vertex>',
			// Head and tail beat up off the mud together, the middle stays down.
			`#include <begin_vertex>
			float beat = sin(flopTime * 17.0 + flop * 20.0) * 0.5 + 0.5;
			transformed.y += position.z * position.z * 2.6 * beat * fract(flop * 7.0);
			transformed.x += position.z * position.z * 1.5 * sin(flopTime * 17.0 + flop * 20.0 + 0.8) * fract(flop * 7.0);`,
		);
	};
	material.customProgramCacheKey = () => `ana-fish:${atmosphereKey(material)}`;
	const mesh = new InstancedMesh(fishShape(), material, FISH);
	mesh.name = 'ebb:fish';
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.castShadow = true;
	mesh.userData.noCutaway = true;
	const flop = new InstancedBufferAttribute(new Float32Array(FISH), 1).setUsage(DynamicDrawUsage);
	mesh.geometry.setAttribute('flop', flop);
	for (let i = 0; i < FISH; i++) mesh.setColorAt(i, TINTS[i % TINTS.length]!);
	mesh.count = 0;
	let all: Fish[] = [];
	const m = new Matrix4();
	const q = new Quaternion();
	const e = new Euler();
	const s = new Vector3();
	return {
		mesh,
		strand(spots) {
			all = spots.slice(0, FISH).map(({ x, z }) => ({ at: new Vector3(x, -2, z), v: new Vector3(), yaw: rng.range(0, 6.3), roll: 0, spin: 0, wait: rng.range(0.1, 1), size: rng.range(1.15, 1.65), up: false, gone: false }));
		},
		update(dt, floor, shown, heir, still) {
			time.value += dt;
			let n = 0;
			all.forEach((f, i) => {
				if (f.gone) return;
				const y = floor(f.at.x, f.at.z) + 0.05 * f.size;
				if (f.up) {
					f.v.y -= 11 * dt;
					f.at.addScaledVector(f.v, dt);
					f.roll += f.spin * dt;
					if (f.at.y <= y && f.v.y < 0) {
						f.up = false;
						f.at.y = y;
						// Always comes down flat on one side or the other.
						f.roll = Math.round(f.roll / Math.PI) * Math.PI;
					}
				} else {
					f.at.y = y;
					f.wait -= dt;
					const near = heir && Math.hypot(heir.x - f.at.x, heir.z - f.at.z) < 0.9;
					if (!still && shown(f.at.x, f.at.z) && (near || f.wait <= 0)) {
						f.up = true;
						f.wait = rng.range(0.35, 1.5);
						const away = near ? Math.atan2(f.at.x - heir.x, f.at.z - heir.z) : rng.range(0, 6.3);
						const push = near ? 1.5 : 0.45;
						f.v.set(Math.sin(away) * push, near ? 3.6 : rng.range(1.5, 2.8), Math.cos(away) * push);
						f.spin = Math.PI * (rng.next() < 0.5 ? -1 : 1) * rng.range(1.5, 3);
						f.yaw += rng.range(-1, 1);
					}
				}
				if (!shown(f.at.x, f.at.z)) return;
				// 0 lies flat and still.
				flop.setX(n, still ? 0 : (i + 1) * 0.137);
				mesh.setMatrixAt(n++, m.compose(f.at, q.setFromEuler(e.set(0, f.yaw, f.roll, 'YXZ')), s.setScalar(f.size)));
			});
			mesh.count = n;
			flop.needsUpdate = true;
			mesh.instanceMatrix.needsUpdate = true;
		},
		sweep(taken, v, lift) {
			for (const f of all) {
				if (f.gone || f.spin > 90 || !taken(f.at.x, f.at.z)) continue;
				f.up = true;
				f.at.y = lift;
				f.v.copy(v).multiplyScalar(rng.range(0.9, 1.25));
				f.v.y = rng.range(3.5, 6);
				f.v.z += rng.range(-1, 1);
				f.yaw = -Math.PI / 2;
				f.roll = Math.PI / 2;
				f.spin = 100;
			}
			// Back in the river once they come down.
			for (const f of all) if (f.spin > 90 && f.v.y < 0 && f.at.y < 0.3) f.gone = true;
		},
		clear() {
			all = [];
			mesh.count = 0;
		},
		dispose() {
			mesh.geometry.dispose();
			mesh.dispose();
			material.dispose();
		},
	};
}
