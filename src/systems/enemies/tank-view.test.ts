import { Box3, type InstancedMesh, Matrix4, Mesh, type Object3D } from 'three';
import { STROKE_ORDER } from '@art/strokes';
import { describe, expect, it } from 'vitest';
import { createBrain, type Brain } from './ai';
import { createTankView, poseFor, type TankView } from './tank-view';
import { TUNING } from './tuning';

const T = TUNING.tank;
const meshes = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
const shown = (m: Object3D): boolean => m.visible && (!m.parent || shown(m.parent));

function posed(state: Brain['state'], set: Partial<Brain> = {}): { view: TankView; brain: Brain } {
	const brain = Object.assign(createBrain('tank', 0, 0), { state, timer: 1 }, set);
	const view = createTankView(T);
	settle(view, brain);
	return { view, brain };
}
function settle(view: TankView, brain: Brain): void {
	view.follow(brain);
	for (let i = 0; i < 90; i++) view.animate(1 / 60, 1);
	view.group.updateMatrixWorld(true);
}
/** The top of its body and boat: rings, shadow and lamplight lie on the ground. */
const top = (view: TankView) => new Box3().setFromObject(view.group).max.y;

describe('the tank\'s view', () => {
	it('stands half as high again to wind up as to walk, so the tell reads by shape', () => {
		const walk = top(posed('chase').view);
		expect(top(posed('telegraph').view)).toBeGreaterThan(walk * 1.4);
		expect(top(posed('idle').view)).toBeLessThan(walk - 0.3);
	});

	it('shows its fight in a pose for each part of it', () => {
		const at = (state: Brain['state'], set: Partial<Brain> = {}) => poseFor(Object.assign(createBrain('tank', 0, 0), { state, timer: 1 }, set));
		expect([at('idle'), at('chase'), at('chase', { steady: 1 }), at('telegraph'), at('lunge'), at('recover'), at('open'), at('open', { timer: 0.1 })]).toEqual(['sleep', 'walk', 'brace', 'rear', 'slam', 'stuck', 'bare', 'haul']);
	});

	it('fills the ground where the slam lands, and is full as it does', () => {
		const { view } = posed('telegraph');
		const rings = () => meshes(view.group).filter((m) => shown(m) && m.position.z > 1.2 && m.position.y < 0.1);
		expect(rings()).toHaveLength(0);
		view.setTelegraph(1);
		// An heir whose middle is outside the rim is not touched.
		const safe = T.melee!.hitRadius + 0.45;
		expect(rings().map((m) => m.scale.x)).toEqual([safe, safe, safe, safe]);
		view.setTelegraph(null);
		expect(rings()).toHaveLength(0);
	});

	it('wears its boat in worse repair after each break, down to the ribs', () => {
		const { view, brain } = posed('open');
		// The hull has the only bodies over a hundred triangles hanging off the hinge, one of three shown.
		const hulls = () => view.group.children[0]!.children[0]!.children.at(-1)!.children[0]!.children.slice(0, 3).map((h) => h.visible);
		expect(hulls()).toEqual([true, false, false]);
		for (const [breaks, want] of [[1, [false, true, false]], [2, [false, false, true]], [5, [false, false, true]]] as const) {
			view.breakOpen({ x: 1, z: 0 }, breaks);
			expect(hulls()).toEqual(want);
			settle(view, brain);
		}
	});

	it('throws splinters that are gone within a second, and is done dying by then', () => {
		const { view } = posed('open');
		const splinters = meshes(view.group).find((m) => m.name === 'enemy:splinters')!;
		view.breakOpen({ x: 1, z: 0 }, 1);
		expect(splinters.visible).toBe(true);
		for (let i = 0; i < 60; i++) view.animate(1 / 60, 1);
		expect(splinters.visible).toBe(false);
		view.die();
		expect(view.animate(1 / 60, 1)).toBe(true);
		let frames = 0;
		while (view.animate(1 / 60, 1) && frames < 120) frames++;
		expect(frames).toBeLessThan(60);
	});

	it('rocks when struck bare, stands firm when its boat takes the hit, and is thrown by the last one', () => {
		const lean = (hit: (v: TankView) => void) => {
			const { view } = posed('open');
			hit(view);
			view.animate(1 / 60, 1, true);
			return Math.abs(view.group.children[0]!.rotation.x) + Math.abs(view.group.children[0]!.rotation.z);
		};
		const blow = { x: 1, z: 0, knockback: 6 };
		expect(lean((v) => v.flash(blow))).toBeGreaterThan(0.2);
		expect(lean((v) => v.shrug())).toBe(0);
		const { view } = posed('open');
		view.die(blow, 0.8);
		let dusty = false;
		while (view.animate(1 / 60, 1)) dusty ||= view.dust;
		expect(view.group.position.x).toBeCloseTo(0.8);
		expect(dusty).toBe(true);
	});

	it('draws its splinters unseen while it fades in, so the first break builds no shader', () => {
		const { view } = posed('spawning');
		const splinters = meshes(view.group).find((m) => m.name === 'enemy:splinters') as InstancedMesh;
		view.animate(1 / 60, 0.2);
		expect(splinters.visible).toBe(true);
		const first = new Matrix4();
		splinters.getMatrixAt(0, first);
		expect(first.getMaxScaleOnAxis()).toBe(0);
		view.animate(1 / 60, 1);
		expect(splinters.visible).toBe(false);
	});

	it('is never faded by the camera cutaway', () => {
		const { view } = posed('telegraph');
		for (const m of meshes(view.group)) if (!(m.material as { transparent?: boolean }).transparent) expect(m.userData.noCutaway, m.name).toBe(true);
	});

	it('draws its warnings over the fight\'s strokes and clear of a stream\'s water', () => {
		const view = createTankView(TUNING.tank);
		view.setTelegraph(0.5);
		const flat = view.group.children.filter((o) => o.visible && o.renderOrder > STROKE_ORDER);
		expect(flat).toHaveLength(4);
		for (const o of flat) expect(o.position.y).toBeGreaterThan(0.055);
	});
});
