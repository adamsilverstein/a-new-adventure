import { GreaterDepth, type Mesh, type ShaderMaterial, type Color } from 'three';
import { describe, expect, it } from 'vitest';
import { behindBoat } from './hidden';
import { createCritterView, createEnemyView, type EnemyView } from './views';

const camera = { x: 0, y: 13, z: 10.2 };

describe('behindBoat (#612)', () => {
	const enemy = { x: 0, z: 0 };

	it('is true for an enemy close behind a tank, as the camera sees it', () => {
		for (const z of [0.6, 1, 1.5, 2]) expect(behindBoat(enemy, { x: 0, z }, camera)).toBe(true);
	});

	it('is false in front of the tank, beside it, or far behind it', () => {
		expect(behindBoat(enemy, { x: 0, z: -1.2 }, camera)).toBe(false);
		expect(behindBoat(enemy, { x: 2.4, z: 0.8 }, camera)).toBe(false);
		expect(behindBoat(enemy, { x: 0, z: 5 }, camera)).toBe(false);
	});

	it('follows the sight line at the side of the screen', () => {
		const far = { x: 9, z: 0 };
		expect(behindBoat(far, { x: 7.4, z: 1.8 }, camera)).toBe(true);
		expect(behindBoat(far, { x: 10.6, z: 1.8 }, camera)).toBe(false);
	});
});

describe('the hidden shape', () => {
	const views: [string, () => EnemyView][] = [
		['rusher', () => createEnemyView('rusher', 0.5, 0.7)],
		['weak rusher', () => createEnemyView('weak-rusher', 0.45, 0.65)],
		['caster', () => createEnemyView('caster', 0.5, 0.7)],
		['critter', () => createCritterView(0.3)],
	];
	const shape = (v: EnemyView) => v.group.getObjectByName('enemy:hidden') as Mesh;
	const red = (m: Mesh) => {
		const c = (m.material as ShaderMaterial).uniforms.colour!.value as Color;
		return c.r > c.b;
	};

	it.each(views)('%s: drawn only when asked, and red only through a wind-up', (_name, make) => {
		const view = make();
		const m = shape(view);
		expect(m.visible).toBe(false);
		expect((m.material as ShaderMaterial).depthFunc).toBe(GreaterDepth);
		view.hidden!(true);
		expect(m.visible).toBe(true);
		expect(red(m)).toBe(false);
		view.setTelegraph(0.4);
		view.hidden!(true);
		expect(red(m)).toBe(true);
		view.die();
		expect(m.visible).toBe(false);
	});
});
