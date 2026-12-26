import { type BufferGeometry, Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STROKE_ORDER } from '@art/strokes';
import { createCritterView, createEnemyView, createShotView } from './views';

const meshes = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
const lit = (o: Object3D) => meshes(o).find((m) => m.castShadow)!;
const skin = (o: Object3D) => lit(o).material as MeshStandardMaterial;

describe('enemy views', () => {
	it('tints only the enemy that is winding up', () => {
		const a = createEnemyView('rusher', 0.5, 0.7);
		const b = createEnemyView('rusher', 0.5, 0.7);
		expect(lit(a.group).geometry).toBe(lit(b.group).geometry);
		a.setTelegraph(0.5);
		a.animate(0.016, 1);
		b.animate(0.016, 1);
		expect(skin(a.group).emissive.getHex()).not.toBe(0);
		expect(skin(b.group).emissive.getHex()).toBe(0);
	});

	it('answers a shrugged-off hit by shaking its shoulders, its wind-up ring still closing', () => {
		for (const view of [createEnemyView('rusher', 0.5, 0.7), createEnemyView('caster', 0.45, 0.65), createCritterView(0.28)]) {
			const pose = lit(view.group).parent!.parent!;
			view.setTelegraph(0.5);
			const rings = () => meshes(view.group).filter((m) => m.visible).length;
			const before = rings();
			view.shrug();
			let lean = 0;
			for (let i = 0; i < 20; i++) {
				view.animate(1 / 60, 1);
				lean = Math.max(lean, Math.abs(pose.rotation.z));
			}
			expect(lean).toBeGreaterThan(0.15);
			expect(pose.rotation.z).toBeCloseTo(0);
			expect(rings()).toBe(before);
		}
	});

	const bodies = () => [createEnemyView('rusher', 0.5, 0.7), createEnemyView('caster', 0.45, 0.65), createCritterView(0.28)];
	const east = { x: 1, z: 0, knockback: 6 };
	/** Where the top of the body leans to, in the world: its pose group's up axis. */
	const lean = (o: Object3D) => {
		o.updateMatrixWorld(true);
		return new Vector3(0, 1, 0).transformDirection(lit(o).parent!.parent!.matrixWorld);
	};

	it('rocks a struck body back along the blow whichever way it faces, holds it through a hit pause, then stands it up', () => {
		for (const facing of [0, 1.2, -2.5]) {
			for (const view of bodies()) {
				view.group.rotation.y = facing;
				view.flash(east);
				for (let i = 0; i < 6; i++) view.animate(1 / 60, 1, true);
				const up = lean(view.group);
				expect(up.x).toBeGreaterThan(0.3);
				expect(up.z).toBeCloseTo(0, 5);
				// Where it stands is its brain's business.
				expect(view.group.position.toArray()).toEqual([0, 0, 0]);
				for (let i = 0; i < 60; i++) view.animate(1 / 60, 1);
				expect(lean(view.group).x).toBeCloseTo(0, 5);
			}
		}
	});

	it('throws a beaten body along the killing blow, brings it down, and turns it to dust', () => {
		for (const view of bodies()) {
			view.setTelegraph(0.5);
			view.die(east, 1.2);
			expect(meshes(view.group).some((m) => m.name === 'enemy:orb' && m.visible)).toBe(false);
			for (let i = 0; i < 5; i++) expect(view.animate(1 / 60, 1, true)).toBe(true);
			expect(view.group.position.x).toBe(0);
			let seconds = 0;
			let dusty = false;
			while (view.animate(1 / 60, 1)) {
				dusty ||= view.dust;
				seconds += 1 / 60;
				// Beaten in its wind-up, it falls without its red.
				if (seconds > 0.1) expect(skin(view.group).emissive.getHex()).toBe(0);
			}
			expect(view.group.position.x).toBeCloseTo(1.2);
			expect(dusty).toBe(true);
			expect(seconds).toBeLessThan(0.6);
		}
	});

	it('draws its warning ring over the drawn effects of the fight', () => {
		const view = createEnemyView('rusher', 0.5, 0.7);
		view.setTelegraph(0.5);
		const ring = meshes(view.group).find((m) => m.geometry.type === 'RingGeometry')!;
		expect(ring.renderOrder).toBeGreaterThan(STROKE_ORDER);
		// And over a forest stream, whose surface lies at 0.04.
		expect(ring.position.y).toBeGreaterThan(0.04);
	});

	it('leaves the shared model alone when one enemy goes', () => {
		for (const make of [() => createEnemyView('caster', 0.45, 0.65), () => createCritterView(0.28)]) {
			const view = make();
			const gone = vi.fn();
			for (const m of meshes(view.group)) (m.geometry as BufferGeometry).addEventListener('dispose', gone);
			view.dispose();
			expect(gone).not.toHaveBeenCalled();
		}
	});

	it('flies a bolt with its flames behind it, and turns them when it is sent back', () => {
		const shot = createShotView(0.25);
		const ball = meshes(shot.group)[0]!;
		/** Which way the flames stream, from the longest reach of the geometry. */
		const flames = () => new Vector3(0, 0, -1).applyEuler(ball.rotation);
		shot.face(1, 0);
		expect(flames().x).toBeCloseTo(-1);
		shot.setDeflected();
		shot.face(-1, 0);
		expect(flames().x).toBeCloseTo(1);
	});

	it('is never faded as a bolt either, whatever its size', () => {
		const shot = createShotView(0.5);
		shot.setDeflected();
		expect(meshes(shot.group)[0]!.userData.noCutaway).toBe(true);
	});

	it('is never faded by the camera cutaway', () => {
		for (const view of [createEnemyView('rusher', 0.5, 0.7), createEnemyView('caster', 0.45, 0.65), createCritterView(0.28)]) {
			const solid = meshes(view.group).filter((m) => !(m.material as MeshStandardMaterial).transparent && m.visible);
			// The orb is under the size camera/ looks at.
			const big = solid.filter((m) => m.name !== 'enemy:orb');
			expect(big.length).toBeGreaterThanOrEqual(2);
			expect(big.every((m) => m.userData.noCutaway === true)).toBe(true);
		}
	});

	it('casts one shadow an enemy: the legs stand in the body\'s', () => {
		for (const view of [createEnemyView('rusher', 0.5, 0.7), createEnemyView('weak-rusher', 0.45, 0.65), createEnemyView('caster', 0.45, 0.65)]) {
			expect(meshes(view.group).filter((m) => m.castShadow)).toHaveLength(1);
		}
	});

	const swing = (o: Object3D) => Math.max(...meshes(o).filter((m) => m.name === 'enemy:leg').map((m) => Math.abs(m.rotation.x)));
	/** The widest leg swing over the last half second of two, stepping the position every `every` frames. */
	const stride = (hz: number, every: number) => {
		const view = createEnemyView('rusher', 0.5, 0.7);
		let most = 0;
		for (let i = 0; i < hz * 2; i++) {
			if (i % every === 0) view.group.position.x += 3.4 / 60;
			view.animate(1 / hz, 1);
			if (i > hz * 1.5) most = Math.max(most, swing(view.group));
		}
		return most;
	};

	it.each([
		['60 Hz', 60, 1],
		['120 Hz', 120, 2],
		['240 Hz', 240, 4],
		['60 Hz at quarter speed', 60, 4],
	])('walks a rusher in full stride on %s', (_name, hz, every) => {
		expect(stride(hz, every)).toBeGreaterThan(0.55);
	});

	it('settles the legs once a rusher stops', () => {
		const view = createEnemyView('rusher', 0.5, 0.7);
		for (let i = 0; i < 10; i++) view.animate(1 / 60, 1);
		expect(swing(view.group)).toBe(0);
		for (let i = 0; i < 30; i++) {
			view.group.position.x += 3.4 / 60;
			view.animate(1 / 60, 1);
		}
		for (let i = 0; i < 60; i++) view.animate(1 / 60, 1);
		expect(swing(view.group)).toBeLessThan(0.02);
	});

	it('does not skip a stride when a lunge follows a wind-up', () => {
		const view = createEnemyView('rusher', 0.5, 0.7);
		for (let i = 0; i < 30; i++) view.animate(1 / 60, 1);
		view.group.position.x += 11 / 60;
		view.animate(1 / 60, 1);
		expect(swing(view.group)).toBeGreaterThan(0);
		expect(swing(view.group)).toBeLessThan(0.07);
	});
});
