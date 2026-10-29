import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';
import { ROOMS } from '../world/rooms';
import { Cutaway } from './cutaway';
import { clampToRoom, groundHalfExtents, lookAhead, RIG, rigOffset } from './framing';

/** Follow smoothing rate; higher is tighter. */
const FOLLOW_RATE = 7;

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls. Sole writer of the camera transform.
 */
export function createCameraSystem(): GameSystem {
	let ctx: GameContext;
	const { x: ox, y: oy, z: oz } = rigOffset(RIG);
	const offset = new Vector3(ox, oy, oz);
	/** Smoothed look-at point on the ground, before shake. */
	const focus = new Vector3();
	const desired = new Vector3();
	const cutaway = new Cutaway();
	const targets = [new Vector3(), new Vector3()];
	let roomSize: { width: number; depth: number } | null = null;
	let snap = true;

	function desiredFocus(): Vector3 | null {
		const player = ctx.entities.player;
		if (!player) return null;
		const lead = player.dashing ? { x: 0, z: 0 } : lookAhead({ x: player.velocity.x, z: player.velocity.z });
		let x = player.position.x + lead.x;
		let z = player.position.z + lead.z;
		if (roomSize) ({ x, z } = clampToRoom({ x, z }, roomSize, groundHalfExtents(RIG, ctx.camera.aspect)));
		return desired.set(x, 0, z);
	}

	return {
		id: 'camera',
		init(c) {
			ctx = c;
			c.camera.fov = RIG.fovDeg;
			c.camera.updateProjectionMatrix();
			c.bus.on('room:entered', ({ roomId }) => {
				roomSize = ROOMS[roomId]?.size ?? null;
				cutaway.restoreAll();
				snap = true;
			});
			c.debug.expose('camera', () => ({
				position: { x: c.camera.position.x, y: c.camera.position.y, z: c.camera.position.z },
				focus: { x: focus.x, y: focus.y, z: focus.z },
				cutaway: cutaway.count,
				cut: cutaway.names(),
			}));
		},
		frame(_alpha, realDt) {
			const want = desiredFocus();
			if (!want) return;
			if (snap) {
				focus.copy(want);
				snap = false;
			} else {
				focus.lerp(want, 1 - Math.exp(-FOLLOW_RATE * realDt));
			}
			ctx.camera.position.copy(focus).add(offset);
			ctx.camera.lookAt(focus);

			const player = ctx.entities.player!;
			const p = player.object.getWorldPosition(targets[0]!);
			targets[0]!.set(p.x, 0.6, p.z);
			targets[1]!.set(p.x, 1.7, p.z);
			cutaway.update(ctx.scene, ctx.camera, targets, player.object, realDt);

			// juice/ writes a shake offset here each frame, before this runs.
			const shake = ctx.camera.userData.shake as { x: number; y: number; z: number } | undefined;
			if (shake) ctx.camera.position.add(shake);
		},
		dispose() {
			cutaway.dispose();
		},
	};
}
