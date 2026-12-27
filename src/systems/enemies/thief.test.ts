import { Group, Object3D, PerspectiveCamera, SpriteMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { nameplate, nameplateBox } from '@core/nameplate';
import { ThiefName } from './thief';

// There is no canvas in Node to letter it on.
vi.mock('@art/caption', () => ({
	nameSprite: () => {
		const sprite = Object.assign(new Object3D(), { material: new SpriteMaterial() });
		sprite.scale.set(3.6, 1, 1);
		return sprite;
	},
}));

afterEach(() => {
	nameplate.shown = null;
});

const DT = 1 / 60;
/** Straight ahead at the enemy's feet, which stand `up` of the way to the top of the screen. */
function setUp(up: number) {
	const camera = new PerspectiveCamera(90, 1);
	camera.position.set(0, -10 * up, 10);
	camera.updateMatrixWorld();
	const body = new Group();
	const name = new ThiefName({ name: 'Bramblejaw', heirName: 'Aldric', kind: 'caster' }, body);
	const run = (seconds: number, away = 5) => {
		for (let t = 0; t < seconds; t += DT) name.frame(DT, away, camera);
	};
	const move = (to: number) => {
		camera.position.y = -10 * to;
		camera.updateMatrixWorld();
	};
	return { camera, name, run, move, label: body.children[0]! };
}

it('puts the name over the head, and under the feet when it would be cut off at the top (#638)', () => {
	const low = setUp(0);
	low.run(0.5);
	expect(low.label.position.y).toBeGreaterThan(0);
	const high = setUp(0.8);
	high.run(0.5);
	expect(high.label.position.y).toBeLessThan(0);
	expect(high.label.visible).toBe(true);
	expect(nameplateBox(high.camera)!.y1).toBeLessThan(1);
});

it('fades before it changes places, when the view moves under it', () => {
	const t = setUp(0);
	t.run(0.5);
	t.move(0.8);
	t.run(0.1);
	expect(t.label.position.y).toBeGreaterThan(0);
	t.run(1);
	expect(t.label.position.y).toBeLessThan(0);
	expect(t.label.visible).toBe(true);
});

it('is gone for good once the fight starts, and gives the arrows their place back', () => {
	const t = setUp(0);
	t.run(0.5);
	expect(nameplate.shown).toBe(t.label);
	t.name.hide();
	t.run(1);
	expect([t.label.visible, nameplate.shown]).toEqual([false, null]);
});
