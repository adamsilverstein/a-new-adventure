import { BackSide, BoxGeometry, Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { BrainState } from './brain';
import { createMercy, MERCY_MOTION } from './mercy';
import { createTrollView } from './troll-view';
import { createTroll } from './troll';
import { createGuardianView } from './views';

const FORMS = ['old-stag', 'fawn'] as const;
const meshes = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
/** The lit parts of the body: everything but the outline, the rings and the stars. */
const lit = (o: Object3D) => meshes(o).filter((m) => (m.material as MeshStandardMaterial).isMeshStandardMaterial);

describe('the stag and fawn views', () => {
	it.each(FORMS)('%s glows red through a wind-up, white on a hit, and tints nobody else', (form) => {
		const view = createGuardianView(form);
		const other = createGuardianView(form);
		const hide = lit(view.group)[0]!.material as MeshStandardMaterial;
		view.animate(1 / 60, 'charge-tell', 0.5, 0);
		expect(hide.emissive.r).toBeGreaterThan(hide.emissive.b * 2);
		view.flash();
		view.animate(1 / 60, 'circle', null, 0);
		expect(hide.emissive.getHex()).toBe(0xffffff);
		// The flash fades to nothing, and so does a tell that ends without one.
		for (let i = 0; i < 12; i++) view.animate(1 / 60, 'circle', null, 0);
		expect(hide.emissive.getHex()).toBe(0);
		view.animate(1 / 60, 'charge-tell', 0.5, 0);
		expect(hide.emissive.getHex()).not.toBe(0);
		view.animate(1 / 60, 'charge', null, 0);
		expect(hide.emissive.getHex()).toBe(0);
		expect((lit(other.group)[0]!.material as MeshStandardMaterial).emissive.getHex()).toBe(0);
		// The models are shared, so a view that goes leaves the geometry for the next.
		let disposed = 0;
		for (const m of lit(view.group)) m.geometry.addEventListener('dispose', () => disposed++);
		view.dispose();
		expect(disposed).toBe(0);
	});

	it.each(FORMS)('%s wears its outline, one per limb, all through the fight', (form) => {
		const view = createGuardianView(form);
		for (const state of ['circle', 'charge-tell', 'charge', 'sweep-tell', 'dazed'] as const) {
			view.animate(1 / 60, state, null, 0);
			const shown = meshes(view.group).filter((m) => m.name === 'guardian:outline' && m.visible);
			expect(shown).toHaveLength(12);
		}
	});

	it.each(FORMS)('%s bends its knees: running, pawing and down on them', (form) => {
		// The figure's torso holds four hips, each with a knee as its last child.
		const kneesOf = (view: ReturnType<typeof createGuardianView>) => lit(view.group)[0]!.parent!.children.filter((c) => !(c instanceof Mesh)).slice(0, 4).map((hip) => hip.children.filter((c) => !(c instanceof Mesh)).at(-1)!);
		const view = createGuardianView(form);
		const knees = kneesOf(view);
		view.animate(1 / 60, 'circle', null, 0);
		for (const k of knees) expect(Math.abs(k.rotation.x)).toBeLessThan(0.01);
		const most = [0, 0, 0, 0];
		for (let i = 0; i < 60; i++) {
			view.animate(1 / 60, 'charge', null, 9);
			knees.forEach((k, n) => (most[n] = Math.max(most[n]!, Math.abs(k.rotation.x))));
		}
		for (const m of most) expect(m).toBeGreaterThan(0.4);
		let paw = 0;
		for (let i = 0; i < 30; i++) {
			view.animate(1 / 60, 'charge-tell', 0.5, 0);
			paw = Math.max(paw, knees[0]!.rotation.x);
		}
		expect(paw).toBeGreaterThan(0.6);
		for (let i = 0; i < 180; i++) view.animate(1 / 60, 'kneel', null, 0);
		expect(knees[0]!.rotation.x).toBeGreaterThan(2);
		expect(knees[1]!.rotation.x).toBeGreaterThan(2);
		expect(knees[2]!.rotation.x).toBeLessThan(-0.4);
	});

	it.each(FORMS)('%s kneels with its outline off and stays above the ground', (form) => {
		const view = createGuardianView(form);
		const states: BrainState[] = ['circle', 'kneel'];
		const height = states.map((state) => {
			for (let i = 0; i < 240; i++) view.animate(1 / 60, state, null, 0);
			view.group.updateMatrixWorld(true);
			const [torso] = lit(view.group);
			return torso!.matrixWorld.elements[13]!;
		});
		expect(height[1]).toBeLessThan(height[0]! * 0.5);
		expect(height[1]).toBeGreaterThan(0);
		expect(meshes(view.group).some((m) => m.name === 'guardian:outline' && m.parent!.visible && m.visible)).toBe(false);
	});
});

describe('a guardian brought low', () => {
	const gold = (o: Object3D) => meshes(o).filter((m) => m.name === 'guardian:mercy-outline' && m.visible);

	it.each(FORMS)('%s changes its fighting outline for a gold one on every limb, over a pool of light', (form) => {
		const view = createGuardianView(form);
		// Drawn at no size for a few frames first, so its shaders are ready.
		view.animate(1 / 60, 'circle', null, 0);
		expect(view.group.getObjectByName('guardian:mercy')!.scale.x).toBeLessThan(0.001);
		expect(gold(view.group)).toHaveLength(12);
		for (const o of gold(view.group)) expect(o.scale.x).toBeLessThan(0.001);
		for (let i = 0; i < 5; i++) view.animate(1 / 60, 'circle', null, 0);
		expect(gold(view.group)).toHaveLength(0);
		expect(view.group.getObjectByName('guardian:mercy')!.visible).toBe(false);
		view.animate(1 / 60, 'kneel', null, 0);
		expect(gold(view.group)).toHaveLength(12);
		expect(gold(view.group).every((m) => m.userData.cutawayRim)).toBe(true);
		expect(view.group.getObjectByName('guardian:mercy')!.visible).toBe(true);
		for (const o of gold(view.group)) expect([o.scale.x >= 0.5, o.frustumCulled]).toEqual([true, true]);
		const { r, b } = (gold(view.group)[0]!.material as MeshBasicMaterial).color;
		expect(r).toBeGreaterThan(b);
		// Slain: the light goes out with it.
		view.animate(1 / 60, 'fallen', null, 0);
		expect(gold(view.group)).toHaveLength(0);
		view.dispose();
	});

	it('gives the troll the same gold as it sits', () => {
		const view = createTrollView(createTroll(0, 0));
		view.animate(1 / 60, 'kneel', null, 0);
		expect(gold(view.group).length).toBeGreaterThan(5);
		expect(meshes(view.group).some((m) => m.name === 'guardian:troll:outline' && m.visible)).toBe(false);
		view.dispose();
	});

	it('prepares the gold again for a body that arrives late, and gives it its full size if it kneels meanwhile', () => {
		const mercy = createMercy();
		const body = () => {
			const hull = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ side: BackSide }));
			hull.scale.setScalar(1.08);
			return new Group().add(hull);
		};
		mercy.dress(body());
		for (let i = 0; i < 6; i++) mercy.animate(1 / 60, false, 3);
		const late = body();
		mercy.dress(late);
		mercy.animate(1 / 60, false, 3);
		expect(gold(late)).toHaveLength(1);
		expect(gold(late)[0]!.scale.x).toBeLessThan(0.001);
		mercy.animate(1 / 60, true, 3);
		expect(gold(late)[0]!.scale.toArray()).toEqual([1.08, 1.08, 1.08]);
		mercy.dispose();
	});

	it('breathes, and holds still under reduced motion', () => {
		const mercy = createMercy();
		const body = new Group();
		const hull = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ side: BackSide }));
		body.add(hull);
		mercy.dress(body);
		const { color } = body.children[1] instanceof Mesh ? (body.children[1].material as MeshBasicMaterial) : new MeshBasicMaterial();
		const shades = () => new Set(Array.from({ length: 60 }, () => (mercy.animate(1 / 20, true, 3), color.getHexString()))).size;
		expect(shades()).toBeGreaterThan(10);
		MERCY_MOTION.still = true;
		try {
			expect(shades()).toBe(1);
			expect(mercy.glow()).toBe(1);
		} finally {
			MERCY_MOTION.still = false;
		}
	});
});

describe('a deer as it falls (#637)', () => {
	it.each(['old-stag', 'fawn'] as const)('goes over to either side, the %s\'s head the same but mirrored, with its eyes shut at the end', (form) => {
		const [right, left] = ([1, -1] as const).map((side) => {
			const view = createGuardianView(form);
			const lids = view.group.getObjectByName('guardian:lids')!;
			view.leanTo!(side);
			for (let i = 0; i < 60; i++) view.animate(1 / 60, 'kneel', null, 0);
			expect(lids.visible).toBe(false);
			for (let i = 0; i < 180; i++) view.animate(1 / 60, 'fallen', null, 0);
			view.group.updateMatrixWorld(true);
			expect(lids.visible).toBe(true);
			expect(lids.scale.y).toBe(1);
			const at = lids.getWorldPosition(new Vector3());
			view.dispose();
			return at;
		});
		expect(right!.x).toBeLessThan(-0.5);
		expect(left!.x).toBeCloseTo(-right!.x, 2);
		expect(left!.y).toBeCloseTo(right!.y, 2);
		expect(left!.z).toBeCloseTo(right!.z, 2);
	});
});

describe('the stars over a dazed head', () => {
	it('stay broad to the camera above, all the way round', () => {
		const view = createGuardianView('old-stag');
		const toCamera = new Vector3(0, 1, 0.75).normalize();
		const turn = new Quaternion();
		for (let i = 0; i < 90; i++) {
			view.animate(1 / 60, 'dazed', null, 0);
			view.group.updateMatrixWorld(true);
			const stars = view.group.children.find((c) => c.visible && c.children.length === 3 && c.position.y > 1)!;
			for (const star of stars.children) {
				const facing = new Vector3(0, 0, 1).applyQuaternion(star.getWorldQuaternion(turn));
				expect(Math.abs(facing.dot(toCamera))).toBeGreaterThan(0.6);
			}
		}
	});
});
