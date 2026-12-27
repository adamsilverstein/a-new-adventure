import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { createFlock } from './flock';

const seen = (flock: ReturnType<typeof createFlock>) =>
	Array.from({ length: flock.mesh.count }, (_, i) => {
		const m = new Matrix4();
		flock.mesh.getMatrixAt(i, m);
		return { size: new Vector3().setFromMatrixColumn(m, 0).length(), y: m.elements[13]! };
	}).filter((b) => b.size > 0.01);

describe('the birds a breaking seal puts up (#637)', () => {
	it('leave as the light gets to them, climb, and are gone', () => {
		const flock = createFlock(5);
		flock.animate(null);
		expect(seen(flock)).toHaveLength(0);
		flock.animate(0.1);
		expect(seen(flock)).toHaveLength(0);
		flock.animate(2);
		const up = seen(flock);
		expect(up).toHaveLength(flock.mesh.count);
		for (const b of up) expect(b.y).toBeGreaterThan(2);
		flock.animate(7);
		expect(seen(flock)).toHaveLength(0);
		flock.dispose();
	});
});
