import { type BufferGeometry, Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createCritterView, createEnemyView } from './views';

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

	it('leaves the shared model alone when one enemy goes', () => {
		for (const make of [() => createEnemyView('caster', 0.45, 0.65), () => createCritterView(0.28)]) {
			const view = make();
			const gone = vi.fn();
			for (const m of meshes(view.group)) (m.geometry as BufferGeometry).addEventListener('dispose', gone);
			view.dispose();
			expect(gone).not.toHaveBeenCalled();
		}
	});

	it('swings a rusher\'s legs only while it walks', () => {
		const view = createEnemyView('rusher', 0.5, 0.7);
		const swing = () => Math.max(...meshes(view.group).filter((m) => m.castShadow).map((m) => Math.abs(m.rotation.x)));
		for (let i = 0; i < 10; i++) view.animate(1 / 60, 1);
		expect(swing()).toBe(0);
		let most = 0;
		for (let i = 0; i < 30; i++) {
			view.group.position.x += 3.4 / 60;
			view.animate(1 / 60, 1);
			most = Math.max(most, swing());
		}
		expect(most).toBeGreaterThan(0.4);
		for (let i = 0; i < 60; i++) view.animate(1 / 60, 1);
		expect(swing()).toBeLessThan(0.02);
	});
});
