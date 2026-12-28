import type RAPIER from '@dimforge/rapier3d-compat';
import { lookFor } from '@art/index';
import { FOOTPRINT } from '@art/look/footprints';
import type { GameContext, GameSystem } from '@core/context';
import type { Damageable, Interactable, PlayerHandle } from '@core/entities';
import { groups, Layer } from '@core/physics';
import type { Vec2, Vec3 } from '@core/types';
import { Group, Vector3 } from 'three';
import { MouseAim, pointerOnGround } from './aim';
import { HeirMotor, type MotorInput, type Swing } from './motor';
import { FALLEN_LENGTH, THROWN_MOST, fallWay } from './fall-way';
import { HeldAttack } from './hold';
import { Stride } from './stride';
import { DEFAULT_TUNING, type Tuning } from './tuning';
import { uprightRoll } from './upright';
import { BODY_CENTRE, FALLS_IN, HeirVisual } from './visual';

const RADIUS = 0.4;
const HALF_HEIGHT = 0.45;
/** Lift the collider off the floor so the controller never snags on it. */
const FLOAT = 0.05;
/** How far out the stick counts as running flat out. A worn one never reaches its rim. */
const FULL_TILT = 0.8;
const MOVE_ACTIONS = ['moveUp', 'moveDown', 'moveLeft', 'moveRight'] as const;

/**
 * player/ (#2): the heir controller - move, dash, attack, smash, interact.
 * A Rapier kinematic character controller slides the heir along world/'s
 * static colliders; `HeirMotor` owns the feel. Dash contact with
 * breakables is resolved by combat/ from `PlayerHandle.dashing`.
 */
export function createPlayerSystem(): GameSystem {
	let ctx: GameContext;
	let collider: RAPIER.Collider | null = null;
	let controller: RAPIER.KinematicCharacterController | null = null;
	const tuning: Tuning = structuredClone(DEFAULT_TUNING);
	const motor = new HeirMotor(tuning);
	const visual = new HeirVisual();
	const stride = new Stride();
	/** A guardian here that is no friend, met and not yet settled with. */
	let guarded = false;
	/** A surprise is on its way or under way (#588), even between its waves. */
	let surprised = false;
	/** Rooms this heir has been in and left. */
	const been = new Set<string>();

	const root = new Group();
	root.name = 'heir';
	root.userData[FOOTPRINT] = 0.55;
	root.add(visual.rig);
	/** Simulated positions at the last two steps, for render interpolation. */
	const prev = new Vector3();
	const curr = new Vector3();
	const offset = new Vector3();
	const upright = new Vector3();
	const mouseAim = new MouseAim();
	const held = new HeldAttack();
	const rebasePointer = () => mouseAim.rebase();
	/** `handle.lift` as drawn. */
	let lift = 0;
	let interactTarget: Interactable | null = null;
	/** Back to where an heir thrown to the bank was struck down, and the seconds they are still drawn on the way. */
	const back = new Vector3();
	let thrownFor = 0;
	/** Id of the cinematic holding the heir still, or null. Input is ignored until it ends. */
	let cinematic: string | null = null;
	/** A generation card is up (#479): input is ignored, so nothing pressed there acts unseen behind it. */
	let card = false;

	const handle: PlayerHandle = {
		object: root,
		position: root.position,
		facing: new Vector3(0, 0, 1),
		velocity: new Vector3(),
		dashing: false,
		controllable: false,
		get dashCharges() {
			return motor.dashCharges;
		},
		get thrown() {
			return motor.thrown;
		},
		teleport(to: Vec3) {
			root.position.set(to.x, 0, to.z);
			prev.copy(root.position);
			curr.copy(root.position);
			collider?.setTranslation({ x: to.x, y: BODY_CENTRE + FLOAT, z: to.z });
			motor.reset();
			thrownFor = 0;
			held.stop();
			handle.velocity.set(0, 0, 0);
			handle.dashing = false;
		},
		lieDown: () => drop(),
		applyImpulse(impulse: Vec3) {
			stride.stop();
			motor.push({ x: impulse.x, z: impulse.z });
		},
	};

	/** Body-centre position for event payloads. */
	const pos = (): Vec3 => ({ x: root.position.x, y: BODY_CENTRE, z: root.position.z });
	const flat = (v: Vec2): Vec3 => ({ x: v.x, y: 0, z: v.z });

	/** Mouse aim (see MouseAim for when), or null to aim along the move direction or facing. */
	function aim(heldSwing: boolean): Vec2 | null {
		const { input, time } = ctx;
		const p = input.pointer;
		mouseAim.observe(p, time.elapsed, MOVE_ACTIONS.some((a) => input.pressed(a)));
		const clicked = input.pressedByMouse('attack') || input.pressedByMouse('cast') || (heldSwing && held.byMouse);
		if (!mouseAim.active(time.elapsed, input.device, clicked)) return null;
		const ground = pointerOnGround(ctx.camera, p, 0.5);
		if (!ground) return null;
		const v = { x: ground.x - root.position.x, z: ground.z - root.position.z };
		return Math.hypot(v.x, v.z) > 0.2 ? v : null;
	}

	/** Nothing here is new to the heir, and nothing wants the heir (#640). */
	function quiet(): boolean {
		const { entities, kingdom } = ctx;
		const id = entities.currentRoomId;
		if (!id || entities.hurried || entities.foesAwake || guarded || surprised) return false;
		// Changed for this heir, it is a new room again, until they have been through it themselves (#752).
		return been.has(id) || (kingdom.knewBefore(id) && kingdom.room(id).changedInGeneration !== kingdom.get().generation);
	}

	function moveBy(delta: Vec2, past = motor.dashing): void {
		if (!collider || !controller) {
			root.position.x += delta.x;
			root.position.z += delta.z;
			return;
		}
		const solid = past ? Layer.static : Layer.static | Layer.breakable | Layer.enemy;
		controller.computeColliderMovement(collider, { x: delta.x, y: 0, z: delta.z }, ctx.physics.rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, solid));
		const m = controller.computedMovement();
		const t = collider.translation();
		let to = { x: t.x + m.x, z: t.z + m.z };
		// Not a fallen heir: no door takes them, and `reach` has already found where they can lie.
		if (motor.thrown && handle.controllable) to = ctx.entities.stopAtDoors?.(t, to) ?? to;
		collider.setTranslation({ x: to.x, y: BODY_CENTRE + FLOAT, z: to.z });
		root.position.set(to.x, 0, to.z);
	}

	function swing(s: Swing, heldSwing: boolean): void {
		visual.onSwing(s.combo, s.direction, s.radius);
		ctx.bus.emit('player:attack', {
			origin: { x: root.position.x + s.direction.x * s.reach, y: 0.5, z: root.position.z + s.direction.z * s.reach },
			direction: flat(s.direction),
			radius: s.radius,
			damage: s.damage,
			knockback: s.knockback,
			// A held swing has no rhythm to it: whatever was tapped before the hold, it isn't mashing.
			...(!heldSwing && { pressGap: ctx.input.pressGap('attack') }),
			...(s.combo === -1 && { dashStrike: true as const }),
		});
	}

	/** How far it is to a wall that way, from a spot near the heir, up to a body's length. */
	function openFloor(way: Vec2, from: Vec2): number {
		const { rapier, world } = ctx.physics;
		const ray = new rapier.Ray({ x: root.position.x + from.x, y: 0.4, z: root.position.z + from.z }, flat(way));
		const hit = world.castRay(ray, FALLEN_LENGTH, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, Layer.static | Layer.breakable));
		return hit?.timeOfImpact ?? FALLEN_LENGTH;
	}

	/** How far the heir's whole body could be thrown that way before a wall, a tree or a shut door. */
	function reach(way: Vec2): number {
		const { rapier, world } = ctx.physics;
		const at = { x: root.position.x, y: BODY_CENTRE + FLOAT, z: root.position.z };
		// A little wide, so what is grazed doesn't turn them aside. One who stands against a wall can still be thrown off it.
		const body = new rapier.Capsule(HALF_HEIGHT, RADIUS + 0.03);
		const hit = world.castShape(at, { x: 0, y: 0, z: 0, w: 1 }, flat(way), body, 0, THROWN_MOST, false, rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, Layer.static));
		// Close beside something, the cast now and then goes straight through it. A ray doesn't.
		const ray = world.castRay(new rapier.Ray({ x: at.x, y: 0.4, z: at.z }, flat(way)), THROWN_MOST + RADIUS, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, Layer.static));
		return Math.min(hit?.time_of_impact ?? THROWN_MOST, Math.max(0, (ray?.timeOfImpact ?? Infinity) - RADIUS));
	}

	function drop(): void {
		const near = ctx.entities.damageables.all().filter((d) => d.kind === 'enemy' && d.roomId === ctx.entities.currentRoomId);
		const others = near.map((d) => ({ x: d.position().x - root.position.x, z: d.position().z - root.position.z, radius: d.radius }));
		const { dry } = ctx.entities;
		const at = { x: root.position.x, z: root.position.z };
		const { way, thrown } = fallWay(handle.facing, openFloor, others, { dry: (x, z) => dry?.(at.x + x, at.z + z) ?? true, reach });
		if (thrown.x !== 0 || thrown.z !== 0) {
			// There at once, so what they carried drops where they lie; only the drawing takes the fall's time over it.
			prev.copy(root.position);
			curr.copy(root.position);
			moveBy(thrown, true);
			back.subVectors(curr, root.position);
			thrownFor = FALLS_IN;
		}
		handle.facing.set(way.x, 0, way.z);
		visual.dead = true;
	}

	function nearestInteractable(): Interactable | null {
		if (ctx.entities.hurried) return null;
		const here = root.position;
		let best: Interactable | null = null;
		let bestD = Infinity;
		for (const i of ctx.entities.interactables.all()) {
			if (!i.enabled()) continue;
			const p = i.position();
			const d = Math.hypot(p.x - here.x, p.z - here.z);
			if (d <= i.radius && d < bestD) {
				best = i;
				bestD = d;
			}
		}
		return best;
	}

	return {
		id: 'player',
		init(c) {
			ctx = c;
			c.scene.add(root);
			c.entities.player = handle;

			const { rapier, world } = c.physics;
			collider = world.createCollider(
				rapier.ColliderDesc.capsule(HALF_HEIGHT, RADIUS)
					.setTranslation(0, BODY_CENTRE + FLOAT, 0)
					.setCollisionGroups(groups(Layer.player, Layer.static | Layer.enemy | Layer.breakable | Layer.projectile | Layer.sensor)),
			);
			controller = world.createCharacterController(0.02);
			controller.setSlideEnabled(true);

			// Right click is a dash binding; keep the browser menu out of the way.
			c.renderer?.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

			const damageable: Damageable = {
				id: 'player',
				team: 'player',
				kind: 'player',
				subkind: 'heir',
				get roomId() {
					return c.entities.currentRoomId ?? '';
				},
				radius: 0.45,
				maxHealth: c.run.maxHearts,
				health: c.run.maxHearts,
				position: pos,
				onHit: (hit) => {
					held.stop();
					stride.stop();
					motor.push({ x: hit.direction.x * hit.knockback, z: hit.direction.z * hit.knockback });
					// Only the family shield brings a blow down to nothing.
					if (hit.amount === 0) visual.onBlock(hit.direction);
					else visual.onHit();
				},
				onDeath: () => {
					handle.controllable = false;
					handle.dashing = false;
					drop();
				},
			};
			c.entities.damageables.add(damageable);

			c.bus.on('run:started', () => {
				motor.reset();
				visual.reset();
				stride.stop();
				been.clear();
				thrownFor = 0;
				// generation/ writes the look at each handoff; a save without one still gets a stable heir, young like generation 1's.
				const save = c.kingdom.get();
				visual.setLook(save.heir.look ?? lookFor(save.seed, save.generation, 'young'));
				visual.setShield(save.gift ?? null);
				handle.controllable = true;
				root.visible = true;
				rebasePointer();
			});
			// Home for good (#589): as after a fall, nobody walks, collects or is hurt until the next heir sets out.
			c.bus.on('home:answered', ({ stay }) => {
				if (!stay) return;
				handle.controllable = false;
				handle.dashing = false;
			});
			c.bus.on('gift:blocked', ({ left }) => {
				if (left > 0) visual.setShield(c.kingdom.get().gift ?? null);
				else visual.splitShield();
				visual.drawOver();
			});
			c.bus.on('game:paused', () => held.stop());
			c.bus.on('game:resumed', rebasePointer);
			// magic/ announces the family's bonuses on run:started (before this system's handler) and after every grant.
			c.bus.on('magic:changed', ({ mods }) => (motor.mods = mods));
			// Pose only for casts magic/ actually fired, so a press inside the cooldown doesn't swing.
			// Marks go up where these land (juice/), often between the heir and the camera.
			c.bus.on('enemy:hit', () => visual.drawOver());
			c.bus.on('enemy:died', () => visual.drawOver());
			c.bus.on('player:damaged', () => visual.drawOver());
			c.bus.on('spell:cast', ({ direction }) => visual.onCast(direction));
			c.bus.on('room:exited', ({ roomId }) => been.add(roomId));
			c.bus.on('room:entered', ({ spawn, roomId }) => {
				guarded = surprised = false;
				// Its shader is built for the room's lights here and not at the first blow.
				visual.drawOver();
				handle.teleport(spawn);
				c.bus.emit('player:spawned', { position: pos(), roomId });
			});

			c.bus.on('guardian:encountered', ({ disposition }) => (guarded = disposition !== 'friendly'));
			c.bus.on('guardian:resolved', () => (guarded = false));
			for (const e of ['surprise:warned', 'surprise:started'] as const) c.bus.on(e, () => (surprised = true));
			for (const e of ['surprise:called-off', 'surprise:ended'] as const) c.bus.on(e, () => (surprised = false));

			// Cinematics own the heir between started and ended; an id ending ':kneel' kneels them for it, and one ending ':row' sits them at the oars.
			c.bus.on('cinematic:started', ({ id }) => {
				cinematic = id;
				motor.reset();
				stride.stop();
				handle.velocity.set(0, 0, 0);
				handle.dashing = false;
				visual.kneeling = id.endsWith(':kneel');
				visual.rowing = id.endsWith(':row');
			});
			c.bus.on('cinematic:ended', ({ id }) => {
				if (cinematic !== id) return;
				cinematic = null;
				visual.kneeling = visual.rowing = false;
			});
			// hud/ shows the card on generation:started and ends it with intro:finished, or at once with ?skipIntro=1 (as in touch/).
			c.bus.on('generation:started', () => (card = !c.options.skipIntro));
			c.bus.on('intro:finished', () => (card = false));
			c.bus.on('run:continue', () => (card = false));
			c.bus.on('kingdom:reset', () => {
				cinematic = null;
				visual.kneeling = visual.rowing = false;
			});

			c.debug.expose('player', () => ({
				controllable: handle.controllable,
				cinematic,
				card,
				dashing: handle.dashing,
				dashCharges: motor.dashCharges,
				combo: motor.combo,
				heavy: motor.heavy,
				recovery: motor.recovery,
				stride: stride.amount,
				facing: { ...motor.facing },
				velocity: { x: handle.velocity.x, z: handle.velocity.z },
				interactTarget: interactTarget?.id ?? null,
			}));
			c.debug.expose('heirVisual', () => {
				const heir = visual.heir;
				return heir && { clip: visual.clip, played: [...visual.played], name: heir.group.name, height: heir.height, triangles: heir.triangles, look: c.kingdom.get().heir.look ?? null, shield: c.kingdom.get().gift?.left ?? 0 };
			});
			c.debug.action('heirKneel', (() => visual.kneel()) as never);
			c.debug.expose('playerTuning', () => ({ ...tuning }));
			c.debug.action('tunePlayer', ((patch: Partial<Tuning>) => Object.assign(tuning, patch)) as never);
		},
		update(dt) {
			prev.copy(curr);
			interactTarget = handle.controllable && !cinematic && !card ? nearestInteractable() : null;
			if (thrownFor > 0) {
				stride.stop();
				handle.stride = 0;
				thrownFor = Math.max(0, thrownFor - dt);
				curr.copy(root.position).addScaledVector(back, thrownFor / FALLS_IN);
				return;
			}
			if (!handle.controllable || cinematic || card) {
				held.stop();
				curr.copy(root.position);
				stride.stop();
				handle.stride = 0;
				return;
			}
			const { input, bus } = ctx;
			const axis = input.move();
			// motor.step adds this step's time before it reads `sinceSwing`.
			const heldSwing = held.step(input, motor.sinceSwing + dt);
			const intent: MotorInput = {
				move: { x: axis.x, z: axis.y },
				dash: input.pressed('dash'),
				attack: input.pressed('attack') || heldSwing,
				aim: aim(heldSwing),
			};
			// Others (tests, cutscenes) may set facing directly.
			motor.facing = { x: handle.facing.x, z: handle.facing.z };

			const moved = Math.hypot(handle.velocity.x, handle.velocity.z) > tuning.runSpeed * 0.6;
			const cleared = !ctx.entities.damageables.all().some((d) => d.kind === 'enemy');
			stride.step(dt, { quiet: quiet(), cleared, running: Math.hypot(axis.x, axis.y) >= FULL_TILT, moved });
			if (intent.dash || intent.attack || motor.dashing || (motor.mods.spell && input.pressed('cast'))) stride.stop();
			motor.pace = stride.pace;
			handle.stride = stride.amount;
			const step = motor.step(dt, intent);
			const from = { x: root.position.x, z: root.position.z };
			if (step.dashStarted) {
				held.stop();
				visual.onDash(step.dashStarted);
				bus.emit('player:dash', { from: pos(), direction: flat(step.dashStarted) });
			}
			if (step.swing) swing(step.swing, heldSwing);
			if (step.dashEnded) {
				visual.onDashEnd();
				bus.emit('player:dash-ended', { position: pos() });
			}

			moveBy(step.delta);
			const to = { x: root.position.x, z: root.position.z };

			// True through the dash's final step, so combat/ (which updates after player/) sees its last contact.
			handle.dashing = motor.dashing || (step.dashEnded && !step.swing);
			handle.facing.set(motor.facing.x, 0, motor.facing.z);
			handle.velocity.set((to.x - from.x) / dt, 0, (to.z - from.z) / dt);
			curr.copy(root.position);

			const spell = motor.mods.spell;
			if (spell && input.pressed('cast')) {
				// A request: magic/ decides whether it fires (cooldown). Aims like an attack: mouse, then stick, then facing.
				const dir = intent.aim ?? (Math.hypot(intent.move.x, intent.move.z) > 0.15 ? intent.move : motor.facing);
				const l = Math.hypot(dir.x, dir.z) || 1;
				bus.emit('player:cast', { spellId: spell.id, origin: pos(), direction: { x: dir.x / l, y: 0, z: dir.z / l } });
			}

			if (input.pressed('interact')) {
				const target = nearestInteractable();
				bus.emit('player:interact', { position: pos(), targetId: target?.id ?? null });
				target?.interact();
			}
		},
		frame(alpha, realDt) {
			// Draw between the last two steps; the root stays at the simulated position for other systems.
			offset.lerpVectors(prev, curr, alpha).sub(root.position);
			// Eased, so a step down onto uneven ground isn't a jolt.
			lift += ((handle.lift ?? 0) - lift) * (1 - Math.exp(-22 * realDt));
			offset.y += lift;
			const speed = Math.hypot(handle.velocity.x, handle.velocity.z);
			visual.behindFigure = handle.behindFigure ?? false;
			visual.pace = ctx.time.speed;
			visual.update(realDt * ctx.time.slow, offset, handle.facing, speed, handle.dashing, ctx.time.inHitStop, stride.amount);
			// Stand the heir upright on screen, so it doesn't look tipped over at the sides of the view (#208).
			visual.setScreenRoll(uprightRoll(ctx.camera, ctx.camera.aspect, upright.copy(root.position).add(offset)));
		},
		dispose() {
			if (controller) ctx.physics.world.removeCharacterController(controller);
			if (collider) ctx.physics.world.removeCollider(collider, false);
			ctx.scene.remove(root);
			visual.dispose();
		},
	};
}
