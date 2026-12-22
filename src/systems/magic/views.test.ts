import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BoltView } from './views';

describe('the Ember bolt', () => {
	it.each([[0, 1], [1, 0], [0, -1], [-0.6, 0.8]])('trails its flame behind it flying along (%s, %s)', (dx, dz) => {
		const view = new BoltView(1);
		view.place(3, -2, dx, dz);
		view.group.updateMatrixWorld(true);
		const core = view.group.children.find((c): c is Mesh => c instanceof Mesh && c.name !== 'glow')!;
		const p = core.geometry.getAttribute('position');
		const along = Array.from({ length: p.count }, (_, i) => {
			const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(core.matrixWorld);
			return (v.x - 3) * dx + (v.z + 2) * dz;
		});
		expect(-Math.min(...along)).toBeGreaterThan(Math.max(...along) * 1.3);
	});
});
