import { type Material, type Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { kit } from '../src/art/kit';
import { Cutaway } from '../src/systems/camera/cutaway';
import { RIG, rigOffset } from '../src/systems/camera/framing';

// Standing stones and columns must fade when the heir is behind them. The camera casts only two rays, down the
// middle of the heir, so a shape with a gap or a slant can let both past and stay solid in front of everything else.

const HEIGHTS = [0.2, 0.45, 0.7, 0.95, 1.2, 1.45, 1.7];
const WIDTHS = [-0.24, -0.12, 0, 0.12, 0.24];

/** The share of the heir hidden after the fade, at spots 0.4 to 1.5 m behind a piece and up to 0.2 m to either side. */
function hidden(piece: Object3D, depth: number): number[] {
	const mesh = piece.children[0] as Mesh;
	const solid = mesh.material as Material;
	const scene = new Scene();
	scene.add(piece);
	scene.updateMatrixWorld(true);
	const o = rigOffset(RIG);
	const camera = new PerspectiveCamera(RIG.fovDeg, 16 / 9);
	return [0.4, 0.6, 0.8, 1.1, 1.5].flatMap((gap) =>
		[-0.2, -0.1, 0, 0.1, 0.2].map((x) => {
			const z = -depth / 2 - gap;
			camera.position.set(x, o.y, z + o.z);
			const cutaway = new Cutaway();
			cutaway.update(scene, camera, [new Vector3(x, 0.6, z), new Vector3(x, 1.7, z)], null, 1 / 60);
			const faded = mesh.material !== solid;
			cutaway.restoreAll();
			if (faded) return 0;
			const covered = HEIGHTS.flatMap((y) => WIDTHS.map((dx) => new Vector3(x + dx, y, z))).filter((p) => {
				const ray = p.clone().sub(camera.position);
				return new Raycaster(camera.position, ray.clone().normalize(), 0, ray.length() - 0.05).intersectObject(mesh, false).length > 0;
			});
			return covered.length / (HEIGHTS.length * WIDTHS.length);
		}),
	);
}

const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length;

describe('the heir behind a standing piece', () => {
	const PIECES: [string, number, (seed: number) => Object3D][] = [
		['a 2.2 m standing stone', 0.8, (seed) => kit.menhir({ w: 0.8, d: 0.8, h: 2.2, seed })],
		['a 2.8 m standing stone', 0.8, (seed) => kit.menhir({ w: 0.8, d: 0.8, h: 2.8, seed })],
		['a column', 1, (seed) => kit.column({ w: 1, d: 1, h: 3, seed })],
		['a parapet stub', 0.6, (seed) => kit.parapetStub({ w: 0.7, d: 0.6, h: 0.4, seed })],
	];
	it.each(PIECES)('shows through %s, whatever its shape', (_, depth, make) => {
		for (let seed = 1; seed <= 16; seed++) {
			const seen = hidden(make(seed), depth);
			const spots = `seed ${seed}: ${seen.map((h) => Math.round(h * 100)).join(' ')}`;
			// A stone whose top falls just short of the lower ray covers the shins from one spot; the plain stone did too.
			expect.soft(mean(seen), spots).toBeLessThanOrEqual(0.08);
			expect.soft(Math.max(...seen), spots).toBeLessThan(0.4);
		}
	});
});
