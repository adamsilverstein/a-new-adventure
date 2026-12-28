import type { GameContext, GameSystem } from '@core/context';
import type { PlayerHandle } from '@core/entities';
import { prefersReducedMotion } from '@core/motion';
import { bodyClear, clearNow, LINES } from '@core/in-the-clear';
import type { Vec2 } from '@core/types';
import { type Group, Vector3 } from 'three';
import { ROOMS } from '../world/rooms';
import { blendPose, type CameraPose, Cinematic, gamePose, posePosition } from './cinematic';
import { ClearArea } from './clear';
import { Cutaway } from './cutaway';
import { Sight } from './sight';
import { FOE_SIZE } from '@core/foes';
import { type Foe, frameDuel, holdHeir } from './duel';
import { clampToRoom, groundHalfExtents, lensClear, RIG } from './framing';
import { KneelView, type Look, pullAt } from './kneel';
import { FOLLOW_RATE, Lead } from './lead';
import { Lean } from './lean';
import { Viewing } from './view';

/** Presses that skip a skippable cinematic. Not pause: that still opens the menu. */
const SKIP_ACTIONS = ['attack', 'interact', 'dash'] as const;

/** Points on a kneeling guardian to keep in sight: metres to its side, up, and ahead. Its middle low and high, each side, its tail, its neck and a stag's lowered antlers. */
const KNEELING = [[0, 0.6, 0], [0, 2, 0], [1.2, 0.7, 0], [-1.2, 0.7, 0], [0, 0.7, -1.4], [0, 0.6, 1.7], [0.8, 0.5, 2.8], [-0.8, 0.5, 2.8]] as const;

/** And the top of a troll, who sits as tall as a stag stands. Only the framing needs these: its middle is enough to clear scenery off it. */
const TROLL_SITS = [[0, 3.1, 0], [0.9, 2.6, 0], [-0.9, 2.6, 0]] as const;

/** The heir's death (#637): how close the camera comes, and how far below the body it looks, so there is room for the words. */
const FALL_VIEW = { distance: 6, below: 0.6, pitchDeg: 52 } as const;
/** From a fallen heir's feet to the middle of them and to their head, metres. */
const FALLEN_AT = [0.8, 1.5] as const;

/** Metres round the camera a flown shot keeps clear of the heir. They stay in the picture of a guardian's fall, beside it. */
const LENS_CLEAR = 5;
const FALL_CLEAR = 2.2;

/** The see-through copies are drawn at no size for the last two of a room's first four frames: the first is the longest without them. */
const WARM_FRAMES = 4;
const WARM_DRAWN = 2;
/** How fast it pulls out and back in for a guardian: slower, so a charge doesn't pump the picture. */
const PULL_RATE = 2.2;
/** How fast the picture goes to a kneeling guardian: gently, since nothing presses. */
const KNEEL_RATE = 2.5;
/** Metres before the edge of the clear part at which the picture begins to go with an heir in a fight. */
const HOLD_SOFT = 0.6;

/**
 * camera/ (#2): fixed three-quarter overhead follow camera, room framing,
 * cutaway walls, cinematic push-ins. Sole writer of the camera transform.
 */
export function createCameraSystem(): GameSystem {
	let ctx: GameContext;
	/** Smoothed look-at point on the ground, before shake. */
	const focus = new Vector3();
	/** Where the picture looks: `focus`, but eased towards the edge of the clear part in a fight. */
	const shown = new Vector3();
	const desired = new Vector3();
	const target = new Vector3();
	const cutaway = new Cutaway();
	const lead = new Lead();
	const sees = new Sight();
	const heirAt = new Vector3();
	const targets = sees.middle;
	let warmUp: Group | null = null;
	/** Frames left to draw it for. */
	let warm = 0;
	/** `KNEELING` in the world while a guardian waits for the heir's choice, else empty. */
	let beheld: Vector3[] = [];
	/** What of it the picture has to hold. */
	let framed: Vector3[] = [];
	/** The same, kept for the shot of it falling if it is slain. */
	let falling: Vector3[] = [];
	let roomSize: { width: number; depth: number } | null = null;
	let snap = true;
	/** Metres from the focus: the rig's, or wider while a guardian has to fit in the picture. */
	let distance = RIG.distance;
	/** The guardian the picture has to hold, by its damageable's id, and where it was last (it has no damageable as it kneels). */
	let foeId: string | null = null;
	let foe: Foe | null = null;
	/** What the HUD leaves of the screen to the heir in a fight. */
	const clear = new ClearArea();
	/** Has a kneeling guardian and the heir in the clear until the choice is made (#750). */
	const kneel = new KneelView();
	/** How much of the picture it has, 0 to 1. */
	let pull = 0;
	let cinematic: Cinematic | null = null;
	const viewing = new Viewing();
	const lean = new Lean();
	/** Where the camera would be with no cinematic running. */
	let follow = gamePose(focus);
	const lookAt = new Vector3();
	/** Where drawing starts, metres from the lens, but in a guardian's fall. */
	let lens = 0;
	/** The heir is out of sight, too close to the camera on its way past. */
	let lensCleared = false;
	/** Where a shot had the camera when the heir died in it: the fall sets off from there. */
	let fallFrom: CameraPose | null = null;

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

	/** The heir as drawn this frame: player/ moves `heir-rig` between the simulation's steps. */
	function drawnAt({ object, position: p }: PlayerHandle): Vec2 {
		const rig = object.getObjectByName('heir-rig')?.position;
		return { x: p.x + (rig?.x ?? 0), z: p.z + (rig?.z ?? 0) };
	}

	/** The focus to follow to, with the distance to hold in `y`. */
	function desiredFocus(realDt: number): Vector3 | null {
		const player = ctx.entities.player;
		if (!player) return null;
		if (snap) lead.reset();
		const ahead = lead.step(realDt, {
			position: player.position,
			velocity: player.velocity,
			dashing: player.dashing,
			stride: prefersReducedMotion() ? 0 : (player.stride ?? 0),
			focus,
			alarmed: ctx.entities.foesAwake || ctx.entities.hurried || !!foeId,
		});
		let x = player.position.x + ahead.x;
		let z = player.position.z + ahead.z;
		if (roomSize) ({ x, z } = clampToRoom({ x, z }, roomSize, groundHalfExtents(RIG, ctx.camera.aspect)));
		const against = opponent();
		pull = against && beheld.length ? pullAt(Math.hypot(framed[0]!.x - player.position.x, framed[0]!.z - player.position.z)) : 0;
		if (!against) {
			// The heir and whoever is about to land, all clear of the HUD: at a room's edge the picture stops short of that.
			const { watch } = ctx.entities;
			const seen = watch && (prefersReducedMotion() ? watch.land : [...watch.land, ...watch.also]);
			const struck = lean.moving(seen) && ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.windingUp?.());
			const aside = lean.follow(seen && [player.position, ...seen], () => {
				const sees = clearNow(ctx.camera, ctx.overlay);
				const unsaid = clearNow(ctx.camera, ctx.overlay, LINES);
				// The picture may still be on its way to where it rests. Moving it one way is moving everything the other.
				const [dx, dz] = [shown.x - x, shown.z - z];
				return (p, by) => {
					const [px, pz] = [p.x + dx - by.x, p.z + dz - by.z];
					return !bodyClear(sees, px, pz) ? 0 : bodyClear(unsaid, px, pz) ? 2 : 1;
				};
			}, realDt, struck);
			return desired.set(x + aside.x, RIG.distance, z + aside.z);
		}
		const view = frameDuel({ x, z }, player.position, against, RIG, ctx.camera.aspect, clear.now);
		desired.set(view.x, view.distance, view.z);
		if (pull === 0) {
			kneel.clear();
			return desired;
		}
		const hold = (at: Look): Look => ({ ...holdHeir(at, player.position, at.distance, RIG, ctx.camera.aspect, clear.now, HOLD_SOFT), distance: at.distance });
		const look = kneel.follow(ctx.overlay, realDt, { x: shown.x, z: shown.z, distance }, framed, player.position, RIG, hold);
		return desired.lerp(target.set(look.x, look.distance, look.z), pull);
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
			lens = c.camera.near;
			c.camera.updateProjectionMatrix();
			c.bus.on('room:entered', ({ roomId }) => {
				roomSize = ROOMS[roomId]?.size ?? null;
				cutaway.restoreAll();
				warmUp?.removeFromParent();
				warmUp = null;
				warm = WARM_FRAMES;
				beheld = [];
				snap = true;
				viewing.clear();
				lean.clear();
			});
			c.bus.on('guardian:encountered', ({ guardianId, roomId, disposition }) => void (foeId = disposition === 'friendly' ? null : `${roomId}:${guardianId}`));
			c.bus.on('guardian:yielded', ({ guardianId, position, facing: f = { x: 0, y: 0, z: 1 } }) => {
				kneel.clear();
				const place = ([side, up, ahead]: readonly [number, number, number]) => new Vector3(position.x + f.z * side + f.x * ahead, up, position.z - f.x * side + f.z * ahead);
				beheld = KNEELING.map(place);
				framed = guardianId === 'troll' ? [...beheld.slice(0, 6), ...TROLL_SITS.map(place)] : beheld;
			});
			c.bus.on('guardian:resolved', ({ outcome }) => {
				falling = outcome === 'slain' ? beheld : [];
				beheld = [];
				foeId = foe = null;
			});
			c.bus.on('cinematic:request', (request) => {
				// A new request cuts the running one short; it starts from wherever the camera is now.
				if (cinematic) c.bus.emit('cinematic:ended', { id: cinematic.request.id });
				const from = cinematic ? cinematic.pose(follow) : follow;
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
			// Nothing goes on over a death: not the shot, its title or its bands.
			c.bus.on('player:died', () => {
				if (!cinematic) return;
				const { id } = cinematic.request;
				fallFrom = cinematic.pose(follow);
				cinematic = null;
				c.bus.emit('cinematic:ended', { id });
			});
			c.bus.on('kingdom:reset', () => (cinematic = null));
			c.debug.expose('cinematic', () => (cinematic ? cinematic.request.id : null));
			c.debug.expose('camera', () => ({
				position: { x: c.camera.position.x, y: c.camera.position.y, z: c.camera.position.z },
				focus: { x: shown.x, y: shown.y, z: shown.z },
				distance,
				follow,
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
				// Skipping can take the heir to another room, which ends the scene here: no press is left over for them there.
				if (!cinematic) return input.endStep(SKIP_ACTIONS);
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
			if (foeId || ctx.entities.outlook) clear.follow(ctx.overlay, realDt, snap, beheld.length > 0);
			// A fight that has just ended leaves the picture where it was eased to.
			if (!foe) focus.copy(shown);
			const want = desiredFocus(realDt);
			if (!want) return;
			const wide = want.y;
			want.y = 0;
			if (snap) {
				focus.copy(want);
				distance = wide;
				snap = false;
			} else {
				focus.lerp(want, 1 - Math.exp(-(FOLLOW_RATE + (KNEEL_RATE - FOLLOW_RATE) * pull) * realDt));
				distance += (wide - distance) * (1 - Math.exp(-PULL_RATE * realDt));
				if (Math.abs(wide - distance) < 0.01) distance = wide;
			}
			const { on, near } = ctx.time.fall;
			const player = ctx.entities.player!;
			if (foe) {
				// It follows and pulls out behind the heir, and neither lag may leave them under the HUD.
				// Where they are drawn, not where the last step left them: between steps those differ, and the picture would shake.
				// Kept out of `focus`: easing what was eased the frame before would hang on how long the frames are.
				const held = holdHeir(focus, drawnAt(player), distance, RIG, ctx.camera.aspect, clear.now, HOLD_SOFT);
				shown.set(held.x, 0, held.z);
			} else {
				shown.copy(focus);
			}
			const calm = prefersReducedMotion();
			if (!on) fallFrom = null;
			const { view, outlook } = ctx.entities;
			const steady = !view && outlook !== null;
			follow = viewing.blend(gamePose(shown, distance), view ?? outlook, player.position, ctx.camera.aspect, realDt, roomSize?.width, steady ? clear.now : undefined);
			// For what is drawn to suit the usual picture: the arrows to the doors would loom in this one. A room's own picture keeps them.
			ctx.camera.userData.viewing = viewing.on && !steady;
			let pose = cinematic ? cinematic.pose(follow) : follow;
			// Last, so it wins over a guardian's framing and over any shot.
			if (near > 0 && !calm) pose = blendPose(fallFrom ?? pose, fallenPose(player), near);
			else if (fallFrom && !calm) pose = fallFrom;
			const at = posePosition(pose);
			ctx.camera.position.set(at.x, at.y, at.z);
			ctx.camera.lookAt(lookAt.set(pose.focus.x, pose.focus.y, pose.focus.z));
			const inFall = cinematic?.request.id === 'guardian-fall';
			const from = inFall ? Math.max(lens, lensClear(at.y, pose.pitchDeg)) : lens;
			if (from !== ctx.camera.near) {
				ctx.camera.near = from;
				ctx.camera.updateProjectionMatrix();
			}

			// A shot that flies past the heir would fill the picture with the back of their head.
			const inLens = !on && !!cinematic?.request.path && Math.hypot(at.x - player.position.x, at.y - 1, at.z - player.position.z) < (inFall ? FALL_CLEAR : LENS_CLEAR);
			if (inLens !== lensCleared) player.object.visible = !(lensCleared = inLens);
			const p = player.object.getWorldPosition(heirAt);
			const { facing: f } = player;
			sees.aim({ x: p.x, z: p.z }, ctx.camera.quaternion);
			// Lying down, it is their length along the ground that has to be seen.
			if (on) FALLEN_AT.forEach((d, i) => targets[i]!.set(p.x + f.x * d, 0.3, p.z + f.z * d));
			if (warm > 0) {
				if (warm === WARM_DRAWN) ctx.scene.add((warmUp = cutaway.warmUp(ctx.scene, player.object)));
				warm--;
			} else if (warmUp) {
				warmUp.removeFromParent();
				warmUp = null;
			}
			const sight = cinematic?.request.sight?.map((s) => new Vector3(s.x, s.y, s.z)) ?? [];
			cutaway.update(ctx.scene, ctx.camera, sight.length ? [...targets, ...sight] : targets, player.object, realDt, beheld, inFall, on || cinematic ? null : sees);
			player.behindFigure = cutaway.figureOver && !inFall;

			// juice/ writes a shake offset here each frame, before this runs.
			const shake = ctx.camera.userData.shake as { x: number; y: number; z: number } | undefined;
			// A slain guardian's one still picture (reduced motion) holds quite still.
			const still = inFall && cinematic?.request.path?.length === 1;
			if (shake && !still) ctx.camera.position.add(shake);
		},
		dispose() {
			warmUp?.removeFromParent();
			cutaway.dispose();
		},
	};
}
