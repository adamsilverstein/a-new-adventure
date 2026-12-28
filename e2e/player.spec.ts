import type RAPIER from '@dimforge/rapier3d-compat';
import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test, type GameHook } from './game';

test.beforeEach(({ page }) => noPixels(page));

interface Logged {
	type: string;
	payload: Record<string, unknown>;
}

type PlayerHook = GameHook & {
	player: { dashing: boolean; combo: number; interactTarget: string | null };
	camera: { position: { x: number; y: number; z: number }; focus: { x: number; z: number }; cutaway: number; cut: string[] };
	bus: { log: Logged[] };
	emit(type: string, payload: unknown): void;
	ctx: {
		entities: { player: { teleport(p: { x: number; y: number; z: number }): void; facing: { set(x: number, y: number, z: number): void } } };
	};
};

/** Run `fn` against the hook in the page; the game loop keeps running between calls. */
const game = <T>(page: Page, fn: (g: PlayerHook) => T): Promise<T> =>
	page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** Teleport and face, then clear the event log so assertions see only what follows. */
async function place(page: Page, x: number, z: number, facing = { x: 0, z: 1 }): Promise<void> {
	await page.evaluate(
		({ x, z, facing }) => {
			const g = window.__game as unknown as PlayerHook;
			g.ctx.entities.player.teleport({ x, y: 0, z });
			g.ctx.entities.player.facing.set(facing.x, 0, facing.z);
			g.bus.log.length = 0;
		},
		{ x, z, facing },
	);
}

/**
 * Far outside every room: no colliders, doors or props, so these tests don't
 * depend on world/'s layout. The controller keeps the heir level without a floor.
 */
const VOID = { x: 200, z: 200 };

/** Add a static wall collider (Layer.static, collides with everything) that lives until reload. */
async function addWall(page: Page, x: number, z: number, w: number, d: number): Promise<void> {
	await page.evaluate(
		({ x, z, w, d }) => {
			const g = window.__game as unknown as { ctx: { physics: { rapier: typeof RAPIER; world: RAPIER.World } } };
			const { rapier, world } = g.ctx.physics;
			world.createCollider(rapier.ColliderDesc.cuboid(w / 2, 1.5, d / 2).setTranslation(x, 1.5, z).setCollisionGroups(0x1ffff));
		},
		{ x, z, w, d },
	);
}

test.describe('heir controller', () => {
	test('walks, and walls stop it', async ({ page }) => {
		await bootGame(page, 'player-walk');
		await place(page, VOID.x, VOID.z);
		const walked = await game(page, (g) => {
			g.move(1, 0);
			g.step(30);
			const p = g.playerPosition!;
			g.move(0, 0);
			return p;
		});
		expect(walked.x - 200).toBeGreaterThan(3);

		// A wall whose west face is at x = VOID.x + 3.
		await addWall(page, VOID.x + 3.5, VOID.z + 10, 1, 30);
		await place(page, VOID.x, VOID.z + 10);
		const blocked = await game(page, (g) => {
			g.step(1);
			g.move(1, 0.3);
			g.step(120);
			g.move(0, 0);
			return g.playerPosition!;
		});
		expect(blocked.x - 200).toBeLessThan(3 - 0.35);
		expect(blocked.x - 200).toBeGreaterThan(2.4);
		// Slides along the wall rather than sticking.
		expect(blocked.z - 210).toBeGreaterThan(1);
	});

	test('dashes about three metres along facing, then ends', async ({ page }) => {
		await bootGame(page, 'player-dash');
		await place(page, VOID.x, VOID.z, { x: -1, z: 0 });
		const out = await game(page, (g) => {
			g.press('dash', true);
			g.step(1);
			g.press('dash', false);
			const dashing = g.player.dashing;
			g.step(20);
			return { dashing, after: g.playerPosition!, events: g.bus.log.map((e) => e.type) };
		});
		expect(out.dashing).toBe(true);
		expect(out.after.x - VOID.x).toBeLessThan(-3);
		expect(out.after.x - VOID.x).toBeGreaterThan(-4.5);
		expect(out.events).toContain('player:dash');
		expect(out.events).toContain('player:dash-ended');
	});

	test('stays dashing through the step that ends the dash', async ({ page }) => {
		await bootGame(page, 'player-dash-last-step');
		await place(page, VOID.x, VOID.z, { x: 1, z: 0 });
		const out = await game(page, (g) => {
			g.press('dash', true);
			g.step(1);
			g.press('dash', false);
			for (let i = 0; i < 30; i++) {
				g.step(1);
				if (g.bus.log.some((e) => e.type === 'player:dash-ended')) {
					const atEnd = g.player.dashing;
					g.step(1);
					return { atEnd, after: g.player.dashing };
				}
			}
			return null;
		});
		expect(out).toEqual({ atEnd: true, after: false });
	});

	test("the founder's gauntlets make the finisher bigger", async ({ page }) => {
		await bootGame(page, 'player-gauntlets');
		await place(page, VOID.x, VOID.z);
		const radii = await game(page, (g) => {
			const combo = () => {
				g.bus.log.length = 0;
				for (let i = 0; i < 3; i++) {
					g.press('attack', true);
					g.step(1);
					g.press('attack', false);
					g.step(12);
				}
				g.step(60);
				return g.bus.log.filter((e) => e.type === 'player:attack').map((e) => e.payload.radius as number);
			};
			const before = combo();
			g.emit('item:granted', { itemId: 'founders-gauntlets', source: 'inherited-chest' });
			return { before, after: combo() };
		});
		expect(radii.after[2]).toBeGreaterThan(radii.before[2]!);
		expect(radii.after[0]).toBe(radii.before[0]);
	});

	test('chains a three-hit combo with a bigger finisher', async ({ page }) => {
		await bootGame(page, 'player-combo');
		await place(page, VOID.x, VOID.z);
		const attacks = await game(page, (g) => {
			for (let i = 0; i < 3; i++) {
				g.press('attack', true);
				g.step(1);
				g.press('attack', false);
				g.step(12);
			}
			return g.bus.log.filter((e) => e.type === 'player:attack').map((e) => e.payload.radius as number);
		});
		expect(attacks).toHaveLength(3);
		expect(attacks[2]).toBeGreaterThan(attacks[0]!);
	});

	test('attacking mid-dash is a dash strike', async ({ page }) => {
		await bootGame(page, 'player-dash-strike');
		await place(page, VOID.x, VOID.z, { x: 1, z: 0 });
		const out = await game(page, (g) => {
			g.press('dash', true);
			g.step(1);
			g.press('dash', false);
			g.press('attack', true);
			g.step(1);
			g.press('attack', false);
			return { dashing: g.player.dashing, events: g.bus.log.map((e) => e.type) };
		});
		expect(out.dashing).toBe(false);
		expect(out.events).toEqual(expect.arrayContaining(['player:dash', 'player:attack', 'player:dash-ended']));
	});

	test('interacts with the nearest enabled interactable', async ({ page }) => {
		await bootGame(page, 'player-interact');
		const target = await game(page, (g) => {
			const all = (g.ctx as unknown as { entities: { interactables: { all(): { id: string; roomId: string; enabled(): boolean; position(): { x: number; z: number } }[] } } }).entities.interactables.all();
			const i = all.find((x) => x.enabled() && x.roomId === g.currentRoom)!;
			return { id: i.id, ...i.position() };
		});
		await place(page, target.x, target.z);
		const out = await game(page, (g) => {
			g.step(1);
			const target = g.player.interactTarget;
			g.press('interact', true);
			g.step(1);
			g.press('interact', false);
			return { target, interact: g.bus.log.find((e) => e.type === 'player:interact')?.payload };
		});
		expect(out.target).toBe(target.id);
		expect(out.interact?.targetId).toBe(target.id);
	});

	test('responds to a real key press within 50 ms', async ({ page }) => {
		// Wall-clock timing on a shared CI runner is noise; integration's opt-in latency spec (`npm run latency`) covers it.
		test.skip(!!process.env.CI, 'real-time latency is measured locally, not on CI');
		await bootGame(page, 'player-latency');
		await place(page, VOID.x, VOID.z, { x: 1, z: 0 });
		// Let a few real frames settle the loop.
		await page.waitForTimeout(100);
		const latencies: number[] = [];
		for (let i = 0; i < 5; i++) {
			await page.evaluate(() => {
				const g = window.__game!;
				const start = g.playerPosition!.x;
				let t0 = 0;
				(window as unknown as { latency: Promise<number> }).latency = new Promise<number>((resolve, reject) => {
					window.addEventListener('keydown', () => (t0 = performance.now()), { once: true, capture: true });
					const check = () => {
						if (t0 && Math.abs(g.playerPosition!.x - start) > 1e-3) return resolve(performance.now() - t0);
						if (t0 && performance.now() - t0 > 500) return reject(new Error('no response'));
						requestAnimationFrame(check);
					};
					requestAnimationFrame(check);
				});
			});
			await page.keyboard.down('Space');
			latencies.push(await page.evaluate(() => (window as unknown as { latency: Promise<number> }).latency));
			await page.keyboard.up('Space');
			await page.waitForTimeout(400);
			await place(page, VOID.x, VOID.z, { x: 1, z: 0 });
		}
		latencies.sort((a, b) => a - b);
		const median = latencies[2]!;
		test.info().annotations.push({ type: 'latency', description: `dash response ms: ${latencies.map((l) => l.toFixed(1)).join(', ')}` });
		expect(median).toBeLessThan(50);
	});
});

test.describe('camera', () => {
	test('follows the heir and stays framed on the room', async ({ page }) => {
		await bootGame(page, 'camera-follow');
		const start = await game(page, (g) => g.camera.focus);
		await place(page, VOID.x, VOID.z);
		await page.waitForFunction((x) => (window.__game as unknown as PlayerHook).camera.focus.x > x + 0.5, start.x);
		const cam = await game(page, (g) => g.camera);
		expect(cam.position.y).toBeGreaterThan(8);
		expect(cam.position.z).toBeGreaterThan(cam.focus.z);
		// Clamped to the room: the view never chases the heir out into the void.
		expect(cam.focus.x).toBeLessThan(VOID.x - 100);
	});

	test('cuts away a mesh between the camera and the heir', async ({ page }) => {
		await bootGame(page, 'camera-cutaway');
		// Put a big opaque sheet halfway along the camera's line of sight. The heir is skinned now, so its own
		// mesh can't be cloned as a stand-in (a clone still follows the heir's bones); the dash streak's can,
		// given a plain shape: two level triangles, seen from above.
		await page.evaluate(() => {
			type O = { name: string; visible: boolean; clone(): O; position: { set(x: number, y: number, z: number): void }; scale: { setScalar(s: number): void }; material: { clone(): { transparent: boolean; opacity: number } } & object; geometry: { clone(): { setAttribute(n: string, a: object): void; attributes: { position: { constructor: new (a: Float32Array, n: number) => object } } } } };
			const g = window.__game as unknown as PlayerHook & { ctx: { scene: O & { add(o: O): void; getObjectByName(n: string): O } } };
			const heir = g.playerPosition!;
			const cam = g.camera.position;
			const block = g.ctx.scene.getObjectByName('heir-streak')!.clone();
			const mat = block.material.clone();
			mat.transparent = false;
			mat.opacity = 1;
			Object.assign(block, { material: mat, name: 'test-occluder', visible: true });
			const sheet = block.geometry.clone();
			const position = new sheet.attributes.position.constructor(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1]), 3);
			sheet.setAttribute('position', position);
			sheet.setAttribute('color', position);
			Object.assign(sheet, { boundingBox: null, boundingSphere: null });
			Object.assign(block, { geometry: sheet });
			block.scale.setScalar(1.5);
			block.position.set((heir.x + cam.x) / 2, (1 + cam.y) / 2, (heir.z + cam.z) / 2);
			g.ctx.scene.add(block);
			(window as unknown as { occluder: O }).occluder = block;
		});
		await page.waitForFunction(() => (window.__game as unknown as PlayerHook).camera.cut.includes('test-occluder'));
		// The heir's own mesh is never faded.
		expect((await game(page, (g) => g.camera.cut)).filter((n) => n.startsWith('heir'))).toEqual([]);
		await page.evaluate(() => {
			const o = (window as unknown as { occluder: { removeFromParent(): void } }).occluder;
			o.removeFromParent();
		});
		await page.waitForFunction(() => !(window.__game as unknown as PlayerHook).camera.cut.includes('test-occluder'));
	});
});

test('at the side of a wide room the heir stands upright on screen and its swing arc stays flat (#208)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'player-upright', 'room=woodcutter-camp&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as unknown as { do(a: string, ...x: unknown[]): void; ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.do('setSettings', { damageTaken: 0 });
		g.ctx.entities.player.teleport({ x: 12, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(-1, 0, 0);
	});
	await page.waitForTimeout(500);
	const seen = await page.evaluate(() => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const scene = g.ctx.scene;
		scene.updateMatrixWorld(true);
		const swing = scene.getObjectByName('heir-swing');
		const upright = scene.getObjectByName('heir-upright');
		swing.geometry.computeBoundingBox();
		const box = new swing.geometry.boundingBox.constructor().setFromObject(swing);
		const q = upright.getWorldQuaternion(upright.quaternion.clone());
		const up = upright.up.clone().applyQuaternion(q);
		return { arc: [box.min.y, box.max.y], bodyLean: Math.abs(up.x) };
	});
	// The body leans to counter the view's splay out here; the arc doesn't.
	expect(seen.bodyLean).toBeGreaterThan(0.1);
	expect(seen.arc[0]).toBeCloseTo(0.6, 2);
	expect(seen.arc[1]).toBeCloseTo(0.6, 2);
	expect(errors).toEqual([]);
});
