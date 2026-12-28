import { BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, Sprite, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Cutaway } from './cutaway';
import { RIG, rigOffset } from './framing';
import { Sight } from './sight';

function setup() {
	const scene = new Scene();
	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 13, 10);
	camera.lookAt(0, 0, 0);
	const shared = new MeshStandardMaterial();
	const wall = new Mesh(new BoxGeometry(6, 4, 0.5), shared);
	wall.position.set(0, 2, 2);
	const other = new Mesh(new BoxGeometry(6, 4, 0.5), shared);
	other.position.set(20, 2, 0);
	const heir = new Group();
	heir.add(new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial()));
	scene.add(wall, other, heir);
	const targets = [new Vector3(0, 0.9, 0), new Vector3(0, 1.6, 0)];
	return { scene, camera, wall, other, heir, shared, targets };
}

describe('Cutaway', () => {
	it('fades a wall between camera and heir without touching the shared material', () => {
		const { scene, camera, wall, other, heir, shared, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(1);
		expect(wall.material).not.toBe(shared);
		expect((wall.material as MeshStandardMaterial).opacity).toBeLessThan(0.5);
		expect(other.material).toBe(shared);
		expect(shared.transparent).toBe(false);
	});

	it('keeps a figure outline at full strength, and says while the figure is faded (#610)', () => {
		const { scene, camera, wall, heir, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const line = new MeshBasicMaterial({ color: 0x7fd8ff });
		const rim = new Mesh(new BoxGeometry(6.1, 4.1, 0.6), line);
		rim.position.copy(wall.position);
		rim.userData.cutawayRim = true;
		figure.add(wall, rim);
		scene.add(figure);
		const cut = new Cutaway();
		expect(cut.figureCut).toBe(false);
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect((rim.material as MeshBasicMaterial).opacity).toBe(1);
		expect((wall.material as MeshStandardMaterial).opacity).toBeLessThan(0.7);
		expect(cut.figureCut).toBe(true);
		figure.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.3);
		expect(rim.material).toBe(line);
		expect(cut.figureCut).toBe(false);
	});

	it('draws one copy of no size for each shader a fade could need, and none of the heir (#604)', () => {
		const { scene, wall, other, heir, shared } = setup();
		const clear = new Mesh(new BoxGeometry(6, 4, 0.5), new MeshStandardMaterial({ transparent: true }));
		const floor = new Mesh(new BoxGeometry(6, 4, 0.5), new MeshStandardMaterial());
		floor.userData.noCutaway = true;
		// The same material on a shape with alpha in its colours is another shader.
		const tinted = new Mesh(new BoxGeometry(6, 4, 0.5), shared);
		tinted.geometry.setAttribute('color', new BufferAttribute(new Float32Array(24 * 4), 4));
		scene.add(clear, floor, tinted);
		const cut = new Cutaway();
		const { children } = cut.warmUp(scene, heir);
		expect(children.map((m) => (m as Mesh).geometry)).toEqual([wall.geometry, tinted.geometry]);
		for (const mesh of children as Mesh[]) {
			expect((mesh.material as MeshStandardMaterial).transparent).toBe(true);
			expect(mesh.scale.length()).toBe(0);
		}
		expect([wall.material, other.material, shared.transparent]).toEqual([shared, shared, false]);
	});

	it('has no figure faded when only scenery is cut', () => {
		const { scene, camera, heir, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(1);
		expect(cut.figureCut).toBe(false);
	});

	it('clears scenery off a kneeling guardian, and leaves the guardian itself solid', () => {
		const { scene, camera, wall, other, heir, shared } = setup();
		const guardian = new Group();
		guardian.userData.cutawayWhole = true;
		const body = new Mesh(new BoxGeometry(2, 2, 2), shared);
		body.position.set(20, 1, -2);
		guardian.add(body);
		scene.add(guardian);
		camera.position.set(20, 13, 10);
		const cut = new Cutaway();
		cut.update(scene, camera, [], heir, 1 / 60, [new Vector3(20, 0.6, -2)]);
		expect((other.material as MeshStandardMaterial).opacity).toBeLessThan(0.1);
		expect(body.material).toBe(shared);
		expect(wall.material).toBe(shared);
		expect(cut.figureCut).toBe(false);
		// It stays clear while the camera holds still, without looking again, and one point is looked at a frame.
		const looks = vi.spyOn(Raycaster.prototype, 'set');
		const beheld = [new Vector3(20, 0.6, -2), new Vector3(20, 1, -2), new Vector3(20, 1.4, -2)];
		for (let i = 0; i < 30; i++) cut.update(scene, camera, [], heir, 1 / 60, beheld);
		expect(looks).toHaveBeenCalledTimes(3);
		looks.mockRestore();
		expect(other.material).not.toBe(shared);
		cut.update(scene, camera, [], heir, 0.5);
		expect(other.material).toBe(shared);
	});

	it('thins a kneeling guardian only when it hides the heir head to foot', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		scene.remove(wall);
		const guardian = new Group();
		guardian.userData.cutawayWhole = true;
		const body = new Mesh(new BoxGeometry(2, 0.6, 2), shared);
		guardian.add(body);
		scene.add(guardian);
		const beheld = [new Vector3(0, 0.3, 2)];
		const cut = new Cutaway();
		// Across the lower ray only, as an antler is.
		body.position.set(0, 1.6, 0.4);
		cut.update(scene, camera, [targets[0]!, new Vector3(0, 6, 0)], heir, 1 / 60, beheld);
		expect(body.material).toBe(shared);
		body.scale.y = 6;
		cut.update(scene, camera, targets, heir, 1 / 60, beheld);
		expect(body.material).not.toBe(shared);
	});

	it('restores the wall shortly after it stops occluding', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		wall.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.4);
		expect(cut.count).toBe(1);
		cut.update(scene, camera, targets, heir, 0.2);
		expect(cut.count).toBe(0);
		expect(wall.material).toBe(shared);
	});

	it('honours noCutaway and never cuts the heir', () => {
		const { scene, camera, wall, heir, targets } = setup();
		wall.userData.noCutaway = true;
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(0);
	});

	it('fades a figure whole when any part of it is in the way, and brings it all back', () => {
		const { scene, camera, wall, other, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const hand = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), shared);
		const hidden = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), shared);
		hidden.visible = false;
		figure.add(wall, hand, hidden);
		scene.add(figure);
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		for (const m of [wall, hand]) expect((m.material as MeshStandardMaterial).transparent).toBe(true);
		for (const m of [hidden, other]) expect(m.material).toBe(shared);
		wall.position.x = 40;
		cut.update(scene, camera, targets, heir, 0.3);
		for (const m of [wall, hand]) expect(m.material).toBe(shared);
	});

	it('leaves a cut figure a little more solid than cut scenery, even on a shared material', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const body = new Mesh(wall.geometry, shared);
		body.position.copy(wall.position);
		figure.add(body);
		scene.add(figure);
		new Cutaway().update(scene, camera, targets, heir, 1 / 60);
		expect((wall.material as MeshStandardMaterial).opacity).toBe(0.22);
		expect((body.material as MeshStandardMaterial).opacity).toBe(0.6);
	});

	it('keeps a cut copy glowing as its original does', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const cut = new Cutaway();
		for (const [hex, intensity] of [[0x000000, 1], [0xff2a1a, 0.6], [0x000000, 1]] as const) {
			shared.emissive.setHex(hex);
			shared.emissiveIntensity = intensity;
			cut.update(scene, camera, targets, heir, 1 / 60);
			const copy = wall.material as MeshStandardMaterial;
			expect(copy).not.toBe(shared);
			expect([copy.emissive.getHex(), copy.emissiveIntensity]).toEqual([hex, intensity]);
		}
	});

	it('raises the glow of a cut figure by what its fade takes away, so a red tell still reads', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		figure.add(wall);
		scene.add(figure);
		const cut = new Cutaway();
		for (const intensity of [0.5, 0.2]) {
			shared.emissive.setHex(0xff2a1a);
			shared.emissiveIntensity = intensity;
			cut.update(scene, camera, targets, heir, 1 / 60);
			const copy = wall.material as MeshStandardMaterial;
			expect(copy.emissive.getHex()).toBe(0xff2a1a);
			expect(copy.emissiveIntensity * copy.opacity).toBeCloseTo(intensity);
			expect(shared.emissiveIntensity).toBe(intensity);
		}
	});

	it('tolerates sprites in the line of sight', () => {
		const { scene, camera, heir, targets } = setup();
		const label = new Sprite();
		label.position.set(0, 4, 4);
		label.scale.setScalar(3);
		scene.add(label);
		const cut = new Cutaway();
		expect(() => cut.update(scene, camera, targets, heir, 1 / 60)).not.toThrow();
	});

	it('never cuts particles or small debris in the line of sight', () => {
		const { scene, camera, wall, heir, targets } = setup();
		wall.removeFromParent();
		const sparks = new InstancedMesh(new BoxGeometry(3, 3, 3), new MeshStandardMaterial(), 4);
		sparks.position.set(0, 4, 4);
		const shard = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshStandardMaterial());
		shard.position.set(0, 3.2, 2.5);
		scene.add(sparks, shard);
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60);
		expect(cut.count).toBe(0);
	});
});

describe('Cutaway through a shot of a fall (#637)', () => {
	it('keeps scenery cut once it has been, and the fallen figure solid, until the shot is over', () => {
		const { scene, camera, wall, heir, shared, targets } = setup();
		const figure = new Group();
		figure.userData.cutawayWhole = true;
		const body = new Mesh(new BoxGeometry(3, 3, 1), shared);
		body.position.set(0, 2, 1);
		figure.add(body);
		scene.add(figure);
		const cut = new Cutaway();
		cut.update(scene, camera, targets, heir, 1 / 60, [], true);
		expect(wall.material).not.toBe(shared);
		expect(body.material).toBe(shared);
		wall.position.x = 40;
		cut.update(scene, camera, targets, heir, 1, [], true);
		expect(wall.material).not.toBe(shared);
		figure.position.x = 40;
		cut.update(scene, camera, targets, heir, 1);
		expect(wall.material).toBe(shared);
	});
});

describe('scenery over the heir\'s shins or one side (#631)', () => {
	/** A stone 0.9 m wide with the heir behind it, seen from the game's camera `aside` metres off to the right. */
	function behind({ tall, back, off = 0, aside = 0, wide = 0.9 }: { tall: number; back: number; off?: number; aside?: number; wide?: number }) {
		const scene = new Scene();
		const camera = new PerspectiveCamera(RIG.fovDeg, 16 / 9, 0.1, 200);
		const { y, z } = rigOffset(RIG);
		const stone = new Mesh(new BoxGeometry(wide, tall, 0.5), new MeshStandardMaterial());
		stone.position.set(0, tall / 2, 0);
		const heir = new Group();
		scene.add(stone, heir);
		const at = { x: off, z: -0.25 - back };
		const sight = new Sight();
		const cut = new Cutaway();
		const look = (dt = 1 / 60) => {
			camera.position.set(at.x + aside, y, at.z + z);
			camera.lookAt(at.x + aside, 0.8, at.z);
			camera.updateMatrixWorld();
			sight.aim(at, camera.quaternion);
			cut.update(scene, camera, sight.middle, heir, dt, [], false, sight);
			return cut.count;
		};
		/** How much of the heir the stone covers, 0 to 1. */
		const hidden = () => {
			const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
			let n = 0;
			for (const side of [-0.24, -0.12, 0, 0.12, 0.24]) for (let up = 0.1; up < 1.8; up += 0.25) {
				const to = new Vector3(at.x + right.x * side, up, at.z + right.z * side).sub(camera.position);
				if (new Raycaster(camera.position, to.clone().normalize(), 0, to.length()).intersectObject(stone).length) n++;
			}
			return n / 35;
		};
		return { stone, at, cut, look, hidden };
	}

	it.each([
		{ why: 'its top is just under the waist', tall: 1.9, back: 1.1 },
		{ why: 'its top is just under the waist, further off', tall: 2.7, back: 1.75 },
		{ why: 'it covers one side', tall: 2.8, back: 0.55, off: 0.42, aside: 2 },
		{ why: 'it covers the other side', tall: 2.8, back: 0.55, off: -0.42, aside: -2 },
	])('fades a stone when $why', ({ why: _, ...o }) => {
		const { look, hidden } = behind(o);
		const count = look();
		expect(hidden()).toBeGreaterThan(0.15);
		expect(count).toBe(1);
	});

	it('leaves at most a small part of the heir behind a solid stone, wherever they stand', () => {
		for (const tall of [1.4, 1.7, 2.2, 2.8, 3.4]) for (const aside of [-2, 0, 2]) for (let back = 0.4; back < 2.6; back += 0.2) for (let off = -1; off <= 1.001; off += 0.1) {
			const { look, hidden } = behind({ tall, back, off, aside });
			if (!look()) expect(hidden(), JSON.stringify({ tall, aside, back, off })).toBeLessThan(0.25);
		}
	});

	it('leaves a chest or a crate solid, which hides no more than the legs', () => {
		expect(behind({ tall: 0.95, back: 0.45, wide: 1.4 }).look()).toBe(0);
		// The tallest crate.
		expect(behind({ tall: 1.26, back: 0.45, wide: 1.4 }).look()).toBe(0);
	});

	it('fades what stands on a roof by itself, and with the roof', () => {
		const { look, stone, at } = behind({ tall: 2.8, back: 0.55 });
		const nest = new Mesh(new BoxGeometry(0.9, 0.9, 0.9), new MeshStandardMaterial());
		nest.position.set(0, 3, 0);
		nest.userData.cutawayWithParent = true;
		stone.add(nest);
		look();
		expect((stone.material as MeshStandardMaterial).transparent).toBe(true);
		expect((nest.material as MeshStandardMaterial).transparent).toBe(true);
		// Behind the nest and clear of the stone.
		at.z = -3.4;
		look(1);
		look(1);
		expect((stone.material as MeshStandardMaterial).transparent).toBe(false);
		expect((nest.material as MeshStandardMaterial).transparent).toBe(true);
	});

	it('does not fade an enemy that only stands beside the heir', () => {
		const { look, stone } = behind({ tall: 2.8, back: 0.55, off: 0.42, aside: 2 });
		stone.userData.cutawayWhole = true;
		expect(look()).toBe(0);
	});

	it('never blinks as the heir walks past, or wavers at its edge', () => {
		for (const back of [0.4, 0.8, 1.2]) {
			const { look, at } = behind({ tall: 2.8, back });
			let turns = 0;
			let was = 0;
			for (let i = 0; i < 400; i++) {
				// Four metres to the right, three steps on and two back all the way.
				at.x = -2 + i / 100 + 0.15 * Math.sin(i / 9);
				const now = look();
				if (now !== was) turns++;
				was = now;
			}
			expect(turns, `${back}`).toBe(2);
		}
	});
});
