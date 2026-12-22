import { Box3, Color, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { riverKit } from './index';
import { trollClub } from './troll-parts';

const mesh = (o: Object3D): Mesh => {
	let found: Mesh | undefined;
	o.traverse((c) => (found ??= c instanceof Mesh ? c : undefined));
	return found!;
};

const PETALS = [0xf0d050, 0xe87a8a, 0xf4f0e0, 0x9a8ae0].map((hex) => new Color(hex));

/** How far up each petal faces, at the rails where the flower boxes hang. */
function petals(o: Object3D): number[] {
	const [p, n, c] = ['position', 'normal', 'color'].map((k) => mesh(o).geometry.getAttribute(k)!);
	const up: number[] = [];
	for (let i = 0; i < p!.count; i += 3) {
		if (p!.getY(i) < 0.88) continue;
		// Each face is shaded a little, so compare hue by the channels' ratios.
		const [r, g, b] = [c!.getX(i), c!.getY(i), c!.getZ(i)];
		if (PETALS.some((q) => Math.abs(g / r - q.g / q.r) < 0.01 && Math.abs(b / r - q.b / q.r) < 0.01)) up.push(n!.getY(i));
	}
	return up;
}

describe('bridge flowers', () => {
	it('face up on the mended bridge, and grow on no other', () => {
		const found = petals(riverKit.bridge({ seed: 4, condition: 'mended' }));
		expect(found.length).toBeGreaterThanOrEqual(40);
		expect(Math.min(...found)).toBeGreaterThan(0.3);
		for (const condition of ['broken', 'fallen'] as const) expect(petals(riverKit.bridge({ seed: 4, condition }))).toEqual([]);
	});
});

describe('cairn', () => {
	it('stays under the 0.75 m the camera cutaway starts at, so it needs no flag', () => {
		for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
			const { geometry } = mesh(riverKit.cairn({ seed }));
			geometry.computeBoundingSphere();
			expect(geometry.boundingSphere!.radius, `seed ${seed}`).toBeLessThan(0.75);
		}
	});

	it("has the troll's club lying on the ground in front of it, head and grip both", () => {
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			const pos = mesh(riverKit.cairn({ troll: true, seed })).geometry.getAttribute('position');
			// The club is the last thing in the mesh.
			const from = pos.count - trollClub(seed).build('club', 0).body.getAttribute('position').count;
			const low = { head: Infinity, grip: Infinity };
			for (let i = from; i < pos.count; i++) {
				const end = pos.getX(i) < 0 ? 'head' : 'grip';
				low[end] = Math.min(low[end], pos.getY(i));
				expect(Math.abs(pos.getX(i)), `seed ${seed}`).toBeLessThan(1);
			}
			for (const y of Object.values(low)) expect(Math.abs(y), `seed ${seed}`).toBeLessThan(0.02);
		}
	});
});

describe('portcullis', () => {
	const f = { w: 3.6, d: 0.4, h: 3.2, seed: 4 };

	it('fills its block', () => {
		const size = new Box3().setFromObject(riverKit.portcullis(f)).getSize(new Vector3());
		for (const [got, want] of [[size.x, f.w], [size.y, f.h], [size.z, f.d]] as const) {
			expect(got / want).toBeGreaterThan(0.92);
			expect(got / want).toBeLessThan(1.2);
		}
	});

	it('is shut: nothing shows through it anywhere, and its bars leave room for the light on them', () => {
		const gate = riverKit.portcullis(f);
		gate.updateMatrixWorld(true);
		const ray = new Raycaster();
		for (let x = -1.7; x <= 1.7; x += 0.1) {
			for (let y = 0.1; y < 3.1; y += 0.1) {
				ray.set(new Vector3(x, y, 2), new Vector3(0, 0, -1));
				const [hit] = ray.intersectObject(gate, true);
				expect(hit, `${x},${y}`).toBeDefined();
				// guardian/ lights the bars in the front 7 cm once the seal breaks.
				if (Math.abs(x) < 1.5 && y > 0.2 && y < 2.8) expect(hit!.point.z).toBeLessThan(f.d / 2 - 0.066);
			}
		}
	});
});
