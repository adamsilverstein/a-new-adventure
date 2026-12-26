import { type Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { createSweepMark, sweepEdge, sweepFill } from './sweep-mark';
import { TROLL } from './tuning';

/** The heir's radius (combat/). */
const HEIR = 0.45;

describe('the sweep mark (#612)', () => {
	it('ends where the sweep stops hitting', () => {
		const { reach, hitRadius } = TROLL.sweep;
		for (let a = -1.9; a <= 1.9; a += 0.1) {
			const r = sweepEdge(a);
			expect(Math.hypot(Math.sin(a) * r, Math.cos(a) * r - reach)).toBeCloseTo(hitRadius + HEIR);
		}
	});

	it('fills from the club hand (-x) round to the other side, and is full when it lands', () => {
		const mark = createSweepMark(new MeshBasicMaterial());
		const fill = mark.group.children[0] as Mesh;
		const at = fill.geometry.getAttribute('position');
		const drawn = () => Array.from({ length: Math.min(at.count, fill.geometry.drawRange.count) }, (_, i) => at.getX(i));
		mark.set(0);
		expect(mark.group.visible).toBe(true);
		expect(drawn().length).toBeGreaterThan(0);
		expect(Math.max(...drawn())).toBeLessThanOrEqual(0);
		mark.set(1);
		expect(drawn()).toHaveLength(at.count);
		expect(Math.max(...drawn())).toBeGreaterThan(1);
		mark.set(null);
		expect(mark.group.visible).toBe(false);
		expect(sweepFill(0.5)).toBeGreaterThan(sweepFill(0.2));
	});
});
