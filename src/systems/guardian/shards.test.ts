import { describe, expect, it } from 'vitest';
import { BoxGeometry, type BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { shatter } from './shards';

const SEEDS = [new Vector3(-0.3, 1, 0), new Vector3(0.3, 1.1, 0.05), new Vector3(-0.2, 2.2, 0), new Vector3(0.25, 2.4, -0.05)];

/** A stone 1 x 3 x 0.6, standing on the ground. */
function stone(): BufferGeometry {
	const g = new BoxGeometry(1, 3, 0.6).translate(0, 1.5, 0);
	g.setAttribute('color', new Float32BufferAttribute(new Array(g.getAttribute('position').count * 3).fill(0.5), 3));
	return g;
}

/** Signed volume of closed faces: right only when nothing is missing and every face looks outwards. */
function volume(...parts: BufferGeometry[]): number {
	let sum = 0;
	const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
	for (const g of parts) {
		const p = g.getAttribute('position');
		for (let i = 0; i < p.count; i += 3) {
			a.fromBufferAttribute(p, i);
			b.fromBufferAttribute(p, i + 1);
			c.fromBufferAttribute(p, i + 2);
			sum += a.dot(b.clone().cross(c)) / 6;
		}
	}
	return sum;
}

describe('shatter (#637)', () => {
	const { stump, shards } = shatter(stone(), 0.4, SEEDS);

	it('makes one closed piece per seed, which together are the stone above the foot', () => {
		expect(shards).toHaveLength(SEEDS.length);
		const volumes = shards.map((s) => volume(s.skin, s.core));
		for (const v of volumes) expect(v).toBeGreaterThan(0.05);
		expect(volumes.reduce((a, b) => a + b, 0)).toBeCloseTo(1 * 2.6 * 0.6, 3);
	});

	it('leaves only what is under the foot standing', () => {
		stump.computeBoundingBox();
		expect(stump.boundingBox!.min.y).toBeCloseTo(0);
		expect(stump.boundingBox!.max.y).toBeCloseTo(0.4);
	});

	it('puts every piece back where it was cut from', () => {
		for (const { skin, at } of shards) {
			skin.computeBoundingBox();
			const box = skin.boundingBox!.clone().translate(at);
			expect(box.min.y).toBeGreaterThanOrEqual(0.4 - 1e-4);
			expect(box.max.y).toBeLessThanOrEqual(3 + 1e-4);
			expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(0.5 + 1e-4);
		}
	});
});
