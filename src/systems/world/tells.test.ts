import { Box3, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createMaterials } from './materials';
import { BARE_THRESHOLD_TELLS, buildTell, tellIcon } from './tells';
import type { DoorTell } from './rooms';

const KINDS: DoorTell['kind'][] = ['collapsed-floor', 'flooded', 'opened-wall', 'overgrown', 'scorched', 'barricaded', 'cleared', 'mended', 'silted'];

/** Boxes of a tell's own pieces, leaving out the icon and caption floating over it. */
function pieces(kind: DoorTell['kind']): Box3[] {
	const visual = buildTell({ kind, label: 'x' }, createMaterials(), false, 'north');
	visual.group.updateMatrixWorld(true);
	const anchor = visual.group.getObjectByName('tell-icon-anchor')!;
	const boxes: Box3[] = [];
	visual.group.traverse((o) => {
		let inIcon = false;
		for (let n: typeof o | null = o; n; n = n.parent) if (n === anchor) inIcon = true;
		if (o instanceof Mesh && !inIcon) boxes.push(new Box3().setFromObject(o));
	});
	return boxes;
}

describe('door tells (#204)', () => {
	it('keep the exit light only where they leave the threshold floor bare', () => {
		for (const kind of KINDS) {
			// The lit threshold: the 2 m opening, from the wall line 1 m in, at floor level.
			const onFloor = pieces(kind).some((b) => b.min.y < 0.1 && b.max.x > -0.9 && b.min.x < 0.9 && b.max.z > 0.05 && b.min.z < 1);
			if (BARE_THRESHOLD_TELLS.has(kind)) expect(onFloor, kind).toBe(false);
		}
		expect(BARE_THRESHOLD_TELLS.has('flooded')).toBe(false);
		expect(BARE_THRESHOLD_TELLS.has('scorched')).toBe(false);
	});

	it("never put anything across a passable door's opening, so a changed door doesn't read as barred", () => {
		for (const kind of ['barricaded', 'cleared', 'mended'] as const) {
			// Over the middle of the opening, between knee and head height.
			const across = pieces(kind).filter((b) => b.max.x > -0.5 && b.min.x < 0.5 && b.max.y > 0.6 && b.min.y < 1.9 && b.min.z < 0.6);
			expect(across, kind).toEqual([]);
		}
	});

	it('lays silt low enough to walk over', () => {
		// The banks reach the middle of the doorway; the pebbles lie at its sides.
		const [bank] = pieces('silted').filter((b) => b.min.x < 0 && b.max.x > 0);
		expect(bank!.max.y).toBeGreaterThan(0.04);
		expect(bank!.max.y).toBeLessThan(0.1);
	});

	it('dress the threshold and name the change with an icon for every kind, the river\'s mended and silted too', () => {
		for (const kind of KINDS) {
			expect(pieces(kind).length, kind).toBeGreaterThan(0);
			const icon = tellIcon(kind, createMaterials());
			let meshes = 0;
			icon.group.traverse((o) => o instanceof Mesh && meshes++);
			expect(meshes, kind).toBeGreaterThan(0);
			icon.animate(1.3);
		}
	});
});
