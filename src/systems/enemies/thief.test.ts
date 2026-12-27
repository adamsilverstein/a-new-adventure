import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, SpriteMaterial, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nameplate, nameplateBox } from '@core/nameplate';
import { LooseCape, ThiefName } from './thief';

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
interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** A square screen with these boxes of the HUD on it. */
function screenOf(px: number, scale: number, hud: Box[]) {
	const overlay = {
		clientWidth: px,
		clientHeight: px,
		style: { getPropertyValue: () => String(scale) },
		getBoundingClientRect: () => ({ left: 0, top: 0 }),
		querySelectorAll: () => hud.map((b) => ({ getBoundingClientRect: () => ({ ...b, width: b.right - b.left, height: b.bottom - b.top }) })),
	};
	return { overlay: overlay as unknown as HTMLElement, hud };
}

/** Straight ahead at the enemy's feet, which stand `up` of the way to the top of the screen. */
function setUp(up: number, screen?: ReturnType<typeof screenOf>) {
	const camera = new PerspectiveCamera(90, 1);
	camera.position.set(0, -10 * up, 10);
	camera.updateMatrixWorld();
	const body = new Group();
	const name = new ThiefName({ name: 'Bramblejaw', heirName: 'Aldric', kind: 'caster' }, body);
	const heir = { x: 8, z: 0 };
	const run = (seconds: number, away = 5) => {
		// The heir stands out of the name's way unless a test moves them.
		for (let t = 0; t < seconds; t += DT) name.frame(DT, heir, away, camera, screen?.overlay);
	};
	const move = (to: number) => {
		camera.position.y = -10 * to;
		camera.updateMatrixWorld();
	};
	return { camera, heir, name, run, move, label: body.children[0]! };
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

it('is large enough to read on a small screen, and grows with the text size', () => {
	const tall = (px: number, scale: number) => {
		const t = setUp(0, screenOf(px, scale, []));
		t.run(0.5);
		const { y0, y1 } = nameplateBox(t.camera)!;
		return ((y1 - y0) / 2) * px;
	};
	expect(tall(400, 1)).toBeCloseTo(48);
	expect(tall(800, 2)).toBeCloseTo(96);
	// Where it is large enough already it stays in proportion to the body.
	expect(tall(2000, 1)).toBeCloseTo(100, 0);
});

it('keeps off the hearts and coins: under the feet instead, or unseen until it is clear of them', () => {
	const over = { left: 0, top: 0, right: 400, bottom: 180 };
	const screen = screenOf(400, 1, [over]);
	const t = setUp(0, screen);
	t.run(0.5);
	expect(t.label.position.y).toBeLessThan(0);
	expect(t.label.visible).toBe(true);
	screen.hud.push({ left: 0, top: 180, right: 400, bottom: 400 });
	t.run(1);
	expect(t.label.visible).toBe(false);
	screen.hud.length = 0;
	t.run(1);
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

it('goes, and stays gone, once it would lie over the heir', () => {
	const t = setUp(0);
	t.run(0.5);
	expect(t.label.visible).toBe(true);
	// Between the camera and the enemy, so the name is across them.
	t.heir.x = 0;
	t.heir.z = 5;
	t.run(0.5);
	expect(t.label.visible).toBe(false);
	t.heir.x = 8;
	t.run(1);
	expect(t.label.visible).toBe(false);
});

describe('the cape coming loose', () => {
	const camera = new PerspectiveCamera();
	const rig = () => {
		const mesh = new Mesh(new BoxGeometry(1, 1.2, 0.2, 4, 6).translate(0, 0.6, 0), new MeshStandardMaterial());
		mesh.position.set(0, 0, -2);
		const cape = new LooseCape(mesh);
		const heir = { position: new Vector3(), facing: new Vector3(0, 0, -1) };
		/** The middle of the collar. */
		const collar = () => new Vector3(0, 1.2, 0).applyQuaternion(mesh.quaternion).multiplyScalar(mesh.scale.x).add(mesh.position);
		return { mesh, cape, heir, collar, glint: cape.group.children[1]! };
	};

	it("flies up and over to the heir's shoulders, wherever they have gone, and goes out there in a glint", () => {
		const { mesh, cape, heir, collar, glint } = rig();
		let top = 0;
		let seconds = 0;
		while (mesh.visible && seconds < 2) {
			heir.position.x += 0.03;
			cape.frame(DT, heir, camera);
			if (mesh.visible) top = Math.max(top, collar().y);
			seconds += DT;
		}
		expect(top).toBeGreaterThan(1.6);
		expect(collar().distanceTo(new Vector3(heir.position.x, 1.15, 0))).toBeLessThan(0.25);
		expect(glint.visible).toBe(true);
		expect(glint.position.x).toBeCloseTo(heir.position.x);
		while (cape.frame(DT, heir, camera)) seconds += DT;
		expect(seconds).toBeLessThan(0.8);
	});

	it('fades where it came off when there is no heir to go to', () => {
		const { mesh, cape, glint } = rig();
		while (cape.frame(DT, null, camera));
		expect(mesh.position.toArray()).toEqual([0, 0, -2]);
		expect((mesh.material as MeshStandardMaterial).opacity).toBe(0);
		expect(glint.visible).toBe(false);
	});

	it('fades where it came off with reduced motion', () => {
		vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		try {
			const { mesh, cape, heir } = rig();
			while (cape.frame(DT, heir, camera));
			expect(mesh.position.toArray()).toEqual([0, 0, -2]);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
