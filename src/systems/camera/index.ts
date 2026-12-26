import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';
import { ROOMS } from '../world/rooms';
import { Cinematic, gamePose, posePosition } from './cinematic';
import { Cutaway } from './cutaway';
import { clampToRoom, groundHalfExtents, lookAhead, RIG } from './framing';
import { Viewing } from './view';

/** Presses that skip a skippable cinematic. Not pause: that still opens the menu. */
const SKIP_ACTIONS = ['attack', 'interact', 'dash'] as const;

/** Points on a kneeling guardian to keep in sight: metres to its side, up, and ahead. Its middle low and high, each side, its tail, its neck and a stag's lowered antlers. */
const KNEELING = [[0, 0.6, 0], [0, 2, 0], [1.2, 0.7, 0], [-1.2, 0.7, 0], [0, 0.7, -1.4], [0, 0.6, 1.7], [0.8, 0.5, 2.8], [-0.8, 0.5, 2.8]] as const;

/** Follow smoothing rate; higher is tighter. */
const FOLLOW_RATE = 7;

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls, cinematic push-ins. Sole writer of the camera transform.
 */
export function createCameraSystem(): GameSystem {
	let ctx: GameContext;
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
	const viewing = new Viewing();
	/** Where the camera would be with no cinematic running. */
	let follow = gamePose(focus);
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
				viewing.clear();
			});
			c.bus.on('guardian:yielded', ({ position, facing: f = { x: 0, y: 0, z: 1 } }) => {
				beheld = KNEELING.map(([side, up, ahead]) => new Vector3(position.x + f.z * side + f.x * ahead, up, position.z - f.x * side + f.z * ahead));
			});
			c.bus.on('guardian:resolved', () => (beheld = []));
			c.bus.on('cinematic:request', (request) => {
				// A new request cuts the running one short; it starts from wherever the camera is now.
				if (cinematic) c.bus.emit('cinematic:ended', { id: cinematic.request.id });
				const from = cinematic ? cinematic.pose(follow) : follow;
				cinematic = new Cinematic(request, from);
				c.bus.emit('cinematic:started', { id: request.id });
			});
			c.bus.on('kingdom:reset', () => (cinematic = null));
			c.debug.expose('cinematic', () => (cinematic ? cinematic.request.id : null));
			c.debug.expose('camera', () => ({
				position: { x: c.camera.position.x, y: c.camera.position.y, z: c.camera.position.z },
				focus: { x: focus.x, y: focus.y, z: focus.z },
				follow,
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
			const player = ctx.entities.player!;
			follow = viewing.blend(gamePose(focus), ctx.entities.view, player.position, ctx.camera.aspect, realDt, roomSize?.width);
			// For what is drawn to suit the usual picture: the arrows to the doors would loom in this one.
			ctx.camera.userData.viewing = viewing.on;
			const pose = cinematic ? cinematic.pose(follow) : follow;
			const eye = posePosition(pose);
			ctx.camera.position.set(eye.x, eye.y, eye.z);
			ctx.camera.lookAt(lookAt.set(pose.focus.x, pose.focus.y, pose.focus.z));

			const p = player.object.getWorldPosition(targets[0]!);
			targets[0]!.set(p.x, 0.6, p.z);
			targets[1]!.set(p.x, 1.7, p.z);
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
