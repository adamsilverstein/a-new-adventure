import { Mesh, RingGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createBrain, stepBrain } from './brain';
import { createTroll, provokeTroll, stepTroll } from './troll';
import { createTrollView } from './troll-view';
import { createGuardianView } from './views';

const DT = 1 / 60;
const HEIR = 0.45;
const arena = { halfWidth: 40, halfDepth: 40, boxes: [], planks: [], bounds: { x: 0, z: 0, w: 60, d: 60 } };

interface Blow {
	origin: { x: number; z: number };
	radius: number;
}

/** Runs the real fight until a sweep lands, the heir standing off to one side, and draws its last moment. */
function sweepOf(form: 'troll' | 'old-stag' | 'fawn'): { blow: Blow; at: Vector3; closed: number } {
	const heir = { x: 1.6, z: 1.4, r: HEIR };
	const troll = form === 'troll' ? createTroll(0, 0) : null;
	const stag = troll ? null : createBrain(form as 'old-stag' | 'fawn', 0, 0);
	const view = troll ? createTrollView(troll) : createGuardianView(form as 'old-stag' | 'fawn');
	const brain = (troll ?? stag)!;
	if (troll) provokeTroll(troll);
	for (let i = 0; i < 6000; i++) {
		// The stag closes in and backs off: keep the heir at its side.
		const near = { ...heir, x: brain.x + heir.x, z: brain.z + heir.z };
		const actions = troll ? stepTroll(troll, DT, near, arena) : stepBrain(stag!, DT, near, arena);
		const hit = actions.find((a) => a.type === 'attack' && a.attack === 'sweep') as Blow | undefined;
		if (!hit) continue;
		view.group.position.set(brain.x, 0, brain.z);
		view.group.rotation.y = Math.atan2(brain.fx, brain.fz);
		view.animate(DT, 'sweep-tell', 1, 0);
		view.group.updateMatrixWorld(true);
		const rings: Mesh[] = [];
		// The light a guardian kneels in is a ring too, drawn at no size as the room opens.
		view.group.traverseVisible((o) => o instanceof Mesh && o.geometry instanceof RingGeometry && o.parent?.name !== 'guardian:mercy' && rings.push(o));
		expect(rings).toHaveLength(1);
		return { blow: hit, at: rings[0]!.getWorldPosition(new Vector3()), closed: rings[0]!.getWorldScale(new Vector3()).x };
	}
	throw new Error(`${form} never swept`);
}

describe('the ring of a sweep (#610)', () => {
	it.each(['troll', 'old-stag', 'fawn'] as const)('%s: closes round every point where the heir can be hit, and no wider', (form) => {
		const { blow, at, closed } = sweepOf(form);
		const reach = blow.radius + HEIR;
		for (let a = 0; a < Math.PI * 2; a += 0.1) {
			const d = Math.hypot(blow.origin.x + Math.sin(a) * reach - at.x, blow.origin.z + Math.cos(a) * reach - at.z);
			expect(d).toBeLessThanOrEqual(closed + 1e-3);
			expect(d).toBeGreaterThan(closed - 0.05);
		}
	});
});
