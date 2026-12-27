import type { GameContext, GameSystem } from '@core/context';
import { Vector3 } from 'three';
import { ROOMS } from '../world/rooms';
import { Cinematic, gamePose, posePosition } from './cinematic';
import { Cutaway } from './cutaway';
import { FOE_SIZE, type Foe, frameDuel } from './duel';
import { clampToRoom, groundHalfExtents, lookAhead, RIG } from './framing';

/** Presses that skip a skippable cinematic. Not pause: that still opens the menu. */
const SKIP_ACTIONS = ['attack', 'interact', 'dash'] as const;

/** Points on a kneeling guardian to keep in sight: metres to its side, up, and ahead. Its middle low and high, each side, its tail, its neck and a stag's lowered antlers. */
const KNEELING = [[0, 0.6, 0], [0, 2, 0], [1.2, 0.7, 0], [-1.2, 0.7, 0], [0, 0.7, -1.4], [0, 0.6, 1.7], [0.8, 0.5, 2.8], [-0.8, 0.5, 2.8]] as const;

/** Metres round the camera a flown shot keeps clear of the heir. They stay in the picture of a fall, beside what fell. */
const LENS_CLEAR = 5;
const FALL_CLEAR = 2.2;

/** Follow smoothing rate; higher is tighter. */
const FOLLOW_RATE = 7;
/** How fast it pulls out and back in for a guardian: slower, so a charge doesn't pump the picture. */
const PULL_RATE = 2.2;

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
	/** The same, kept for the shot of it falling if it is slain. */
	let falling: Vector3[] = [];
	let roomSize: { width: number; depth: number } | null = null;
	let snap = true;
	/** Metres from the focus: the rig's, or wider while a guardian has to fit in the picture. */
	let distance = RIG.distance;
	/** The guardian the picture has to hold, by its damageable's id, and where it was last (it has no damageable as it kneels). */
	let foeId: string | null = null;
	let foe: Foe | null = null;
	let cinematic: Cinematic | null = null;
	const lookAt = new Vector3();
	/** The heir is out of sight, too close to the camera on its way past. */
	let lensCleared = false;

	/** Where the guardian here stands. */
	function opponent(): Foe | null {
		if (!foeId) return null;
		const body = ctx.entities.damageables.get(foeId);
		if (body) {
			const at = body.position();
			foe = { x: at.x, z: at.z, ...(FOE_SIZE[body.subkind ?? ''] ?? FOE_SIZE['old-stag']!) };
		}
		return foe;
	}

	/** The focus to follow to, with the distance to hold in `y`. */
	function desiredFocus(): Vector3 | null {
		const player = ctx.entities.player;
		if (!player) return null;
		const lead = player.dashing ? { x: 0, z: 0 } : lookAhead({ x: player.velocity.x, z: player.velocity.z });
		let x = player.position.x + lead.x;
		let z = player.position.z + lead.z;
		if (roomSize) ({ x, z } = clampToRoom({ x, z }, roomSize, groundHalfExtents(RIG, ctx.camera.aspect)));
		const against = opponent();
		if (!against) return desired.set(x, RIG.distance, z);
		const view = frameDuel({ x, z }, player.position, against, RIG, ctx.camera.aspect);
		return desired.set(view.x, view.distance, view.z);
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
			c.bus.on('guardian:encountered', ({ guardianId, roomId, disposition }) => void (foeId = disposition === 'friendly' ? null : `${roomId}:${guardianId}`));
			c.bus.on('guardian:yielded', ({ position, facing: f = { x: 0, y: 0, z: 1 } }) => {
				beheld = KNEELING.map(([side, up, ahead]) => new Vector3(position.x + f.z * side + f.x * ahead, up, position.z - f.x * side + f.z * ahead));
			});
			c.bus.on('guardian:resolved', ({ outcome }) => {
				falling = outcome === 'slain' ? beheld : [];
				beheld = [];
				foeId = foe = null;
			});
			c.bus.on('cinematic:request', (request) => {
				// A new request cuts the running one short; it starts from wherever the camera is now.
				if (cinematic) c.bus.emit('cinematic:ended', { id: cinematic.request.id });
				const from = cinematic ? cinematic.pose(gamePose(focus, distance)) : gamePose(focus, distance);
				cinematic = new Cinematic(request, from);
				if (request.id === 'guardian-fall') beheld = falling;
				c.bus.emit('cinematic:started', { id: request.id });
			});
			// A shot belongs to its room: leaving mid-shot ends it, rather than playing it out over the next one.
			c.bus.on('room:exited', () => {
				// Here and not on room:entered: guardian/ has met the heir by the time that reaches this system.
				foeId = foe = null;
				if (!cinematic) return;
				const { id } = cinematic.request;
				cinematic = null;
				c.bus.emit('cinematic:ended', { id });
			});
			c.bus.on('kingdom:reset', () => (cinematic = null));
			c.debug.expose('cinematic', () => (cinematic ? cinematic.request.id : null));
			c.debug.expose('camera', () => ({
				position: { x: c.camera.position.x, y: c.camera.position.y, z: c.camera.position.z },
				focus: { x: focus.x, y: focus.y, z: focus.z },
				distance,
				cutaway: cutaway.count,
				cut: cutaway.names(),
			}));
		},
		update(dt) {
			// Timed in simulation steps, so a paused or stepped game holds the shot and player/ never stays locked.
			if (!cinematic) return;
			const { input } = ctx;
			if (cinematic.skippable && SKIP_ACTIONS.some((a) => input.pressed(a))) {
				cinematic.skip();
				ctx.bus.emit('cinematic:skipped', { id: cinematic.request.id });
			}
			cinematic.advance(dt * 1000);
			if (cinematic.done) {
				const { id } = cinematic.request;
				cinematic = null;
				if (id === 'guardian-fall') beheld = [];
				ctx.bus.emit('cinematic:ended', { id });
			}
		},
		frame(_alpha, realDt) {
			const want = desiredFocus();
			if (!want) return;
			const wide = want.y;
			want.y = 0;
			if (snap) {
				focus.copy(want);
				distance = wide;
				snap = false;
			} else {
				focus.lerp(want, 1 - Math.exp(-FOLLOW_RATE * realDt));
				distance += (wide - distance) * (1 - Math.exp(-PULL_RATE * realDt));
				if (Math.abs(wide - distance) < 0.01) distance = wide;
			}
			const pose = cinematic ? cinematic.pose(gamePose(focus, distance)) : gamePose(focus, distance);
			const at = posePosition(pose);
			ctx.camera.position.set(at.x, at.y, at.z);
			ctx.camera.lookAt(lookAt.set(pose.focus.x, pose.focus.y, pose.focus.z));

			const player = ctx.entities.player!;
			// A shot that flies past the heir would fill the picture with the back of their head.
			const inLens = !!cinematic?.request.path && Math.hypot(at.x - player.position.x, at.y - 1, at.z - player.position.z) < (cinematic.request.id === 'guardian-fall' ? FALL_CLEAR : LENS_CLEAR);
			if (inLens !== lensCleared) player.object.visible = !(lensCleared = inLens);
			const p = player.object.getWorldPosition(targets[0]!);
			targets[0]!.set(p.x, 0.6, p.z);
			targets[1]!.set(p.x, 1.7, p.z);
			cutaway.update(ctx.scene, ctx.camera, targets, player.object, realDt, beheld, cinematic?.request.id === 'guardian-fall');
			player.behindFigure = cutaway.figureCut;

			// juice/ writes a shake offset here each frame, before this runs.
			const shake = ctx.camera.userData.shake as { x: number; y: number; z: number } | undefined;
			// A slain guardian's one still picture (reduced motion) holds quite still.
			const still = cinematic?.request.id === 'guardian-fall' && cinematic.request.path?.length === 1;
			if (shake && !still) ctx.camera.position.add(shake);
		},
		dispose() {
			cutaway.dispose();
		},
	};
}
