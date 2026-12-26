import type { GameContext, GameSystem } from '@core/context';
import type { PlayerHandle } from '@core/entities';
import { prefersReducedMotion } from '@core/motion';
import { Vector3 } from 'three';
import { ROOMS } from '../world/rooms';
import { blendPose, type CameraPose, Cinematic, gamePose, posePosition } from './cinematic';
import { Cutaway } from './cutaway';
import { clampToRoom, groundHalfExtents, lookAhead, RIG, rigOffset } from './framing';

/** Presses that skip a skippable cinematic. Not pause: that still opens the menu. */
const SKIP_ACTIONS = ['attack', 'interact', 'dash'] as const;

/** Points on a kneeling guardian to keep in sight: metres to its side, up, and ahead. Its middle low and high, each side, its tail, its neck and a stag's lowered antlers. */
const KNEELING = [[0, 0.6, 0], [0, 2, 0], [1.2, 0.7, 0], [-1.2, 0.7, 0], [0, 0.7, -1.4], [0, 0.6, 1.7], [0.8, 0.5, 2.8], [-0.8, 0.5, 2.8]] as const;

/** The heir's death (#637): how close the camera comes, and how far below the body it looks, so there is room for the words. */
const FALL_VIEW = { distance: 6, below: 0.6, pitchDeg: 52 } as const;
/** From a fallen heir's feet to the middle of them and to their head, metres. */
const FALLEN_AT = [0.8, 1.5] as const;

/** Follow smoothing rate; higher is tighter. */
const FOLLOW_RATE = 7;

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls, cinematic push-ins. Sole writer of the camera transform.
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
	/** `KNEELING` in the world while a guardian waits for the heir's choice, else empty. */
	let beheld: Vector3[] = [];
	let roomSize: { width: number; depth: number } | null = null;
	let snap = true;
	let cinematic: Cinematic | null = null;
	const lookAt = new Vector3();

	function desiredFocus(): Vector3 | null {
		const player = ctx.entities.player;
		if (!player) return null;
		const lead = player.dashing ? { x: 0, z: 0 } : lookAhead({ x: player.velocity.x, z: player.velocity.z });
		let x = player.position.x + lead.x;
		let z = player.position.z + lead.z;
		if (roomSize) ({ x, z } = clampToRoom({ x, z }, roomSize, groundHalfExtents(RIG, ctx.camera.aspect)));
		return desired.set(x, 0, z);
	}

	function fallenPose({ position: p, facing: f }: PlayerHandle): CameraPose {
		const { distance, below, pitchDeg } = FALL_VIEW;
		return { focus: { x: p.x + f.x * FALLEN_AT[0], y: 0, z: p.z + f.z * FALLEN_AT[0] + below }, pitchDeg, distance };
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
				beheld = [];
				snap = true;
			});
			c.bus.on('guardian:yielded', ({ position, facing: f = { x: 0, y: 0, z: 1 } }) => {
				beheld = KNEELING.map(([side, up, ahead]) => new Vector3(position.x + f.z * side + f.x * ahead, up, position.z - f.x * side + f.z * ahead));
			});
			c.bus.on('guardian:resolved', () => (beheld = []));
			c.bus.on('cinematic:request', (request) => {
				// A new request cuts the running one short; it starts from wherever the camera is now.
				if (cinematic) c.bus.emit('cinematic:ended', { id: cinematic.request.id });
				const from = cinematic ? cinematic.pose(gamePose(focus)) : gamePose(focus);
				cinematic = new Cinematic(request, from);
				c.bus.emit('cinematic:started', { id: request.id });
			});
			c.bus.on('kingdom:reset', () => (cinematic = null));
			c.debug.expose('cinematic', () => (cinematic ? cinematic.request.id : null));
			c.debug.expose('camera', () => ({
				position: { x: c.camera.position.x, y: c.camera.position.y, z: c.camera.position.z },
				focus: { x: focus.x, y: focus.y, z: focus.z },
				cutaway: cutaway.count,
				cut: cutaway.names(),
			}));
		},
		update(dt) {
			// Timed in simulation steps, so a paused or stepped game holds the shot and player/ never stays locked.
			if (!cinematic) return;
			const { input } = ctx;
			if (cinematic.skippable && SKIP_ACTIONS.some((a) => input.pressed(a))) cinematic.skip();
			cinematic.advance(dt * 1000);
			if (cinematic.done) {
				const { id } = cinematic.request;
				cinematic = null;
				ctx.bus.emit('cinematic:ended', { id });
			}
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
			const { on, near } = ctx.time.fall;
			const player = ctx.entities.player!;
			if (cinematic || near > 0) {
				let pose: CameraPose = gamePose(focus);
				if (cinematic) pose = cinematic.pose(pose);
				if (near > 0 && !prefersReducedMotion()) pose = blendPose(pose, fallenPose(player), near);
				const at = posePosition(pose);
				ctx.camera.position.set(at.x, at.y, at.z);
				ctx.camera.lookAt(lookAt.set(pose.focus.x, pose.focus.y, pose.focus.z));
			} else {
				ctx.camera.position.copy(focus).add(offset);
				ctx.camera.lookAt(focus);
			}

			const p = player.object.getWorldPosition(targets[0]!);
			const { facing: f } = player;
			targets[1]!.set(p.x, 1.7, p.z);
			targets[0]!.set(p.x, 0.6, p.z);
			// Lying down, it is their length along the ground that has to be seen.
			if (on) FALLEN_AT.forEach((d, i) => targets[i]!.set(p.x + f.x * d, 0.3, p.z + f.z * d));
			cutaway.update(ctx.scene, ctx.camera, targets, player.object, realDt, beheld);
			player.behindFigure = cutaway.figureCut;

			// juice/ writes a shake offset here each frame, before this runs.
			const shake = ctx.camera.userData.shake as { x: number; y: number; z: number } | undefined;
			if (shake) ctx.camera.position.add(shake);
		},
		dispose() {
			cutaway.dispose();
		},
	};
}
