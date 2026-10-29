import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls. STUB: fixed offset with smoothing.
 */
export function createCameraSystem(): GameSystem {
	let ctx: GameContext;
	const OFFSET = new Vector3(0, 14, 11);
	/** Smoothed camera position before shake. */
	const follow = new Vector3();
	const desired = new Vector3();

	return {
		id: 'camera',
		init(c) {
			ctx = c;
			follow.copy(c.camera.position);
		},
		frame(_alpha, realDt) {
			const player = ctx.entities.player;
			if (!player) return;
			desired.copy(player.position).setY(0).add(OFFSET);
			follow.lerp(desired, 1 - Math.exp(-8 * realDt));
			ctx.camera.position.copy(follow);
			ctx.camera.lookAt(follow.x - OFFSET.x, follow.y - OFFSET.y, follow.z - OFFSET.z);
			// juice/ writes a shake offset here each frame.
			const shake = ctx.camera.userData.shake as { x: number; y: number; z: number } | undefined;
			if (shake) ctx.camera.position.add(shake);
		},
	};
}
