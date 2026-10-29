import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls. STUB: fixed offset with smoothing.
 */
export function createCameraSystem(): GameSystem {
	let ctx: GameContext;
	const OFFSET = new Vector3(0, 14, 11);
	const target = new Vector3();

	return {
		id: 'camera',
		init(c) {
			ctx = c;
		},
		frame(_alpha, realDt) {
			const player = ctx.entities.player;
			if (!player) return;
			target.copy(player.position).setY(0);
			const desired = target.clone().add(OFFSET);
			ctx.camera.position.lerp(desired, 1 - Math.exp(-8 * realDt));
			ctx.camera.lookAt(ctx.camera.position.clone().sub(OFFSET));
		},
	};
}
