import { ATMOSPHERE } from '@art/look/atmosphere';
import { RIM } from '@art/rim';
import type * as EbbArt from '@art/kit/river/ebb/index';
import type { GameContext, GameSystem } from '@core/context';
import type { View } from '@core/entities';
import { prefersReducedMotion } from '@core/motion';
import { groups, Layer } from '@core/physics';
import { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { RoomId, RoomStateId } from '@core/types';
import type RAPIER from '@dimforge/rapier3d-compat';
import { type Group, Mesh } from 'three';
import { arrival, ROOMS } from '../world/rooms';
import { beyond, blocked, Climb, CLIMB } from './climb';
import { caught, crestAt, due, EBB, EBB_ROOMS, EbbClock, type EbbSlice, onBed, type Phase, reachOf, strandedAt, toll, washedTo } from './rules';
import { createStage, ebbFirsts, type Stage } from './stage';

/** The river, out. */
interface Ebb {
	roomId: RoomId;
	stateId: RoomStateId;
	clock: EbbClock;
	opened: boolean;
	/** The wave has had the heir once: it hurts them, and it won't again. */
	hurt: boolean;
	/** The heir is in the water, on the way to the bank. */
	carry: { from: { x: number; z: number }; to: { x: number; z: number }; t: number; hurts: boolean } | null;
	/** The heir has fallen: it all stands still while that is watched, and the river is back in the next life. */
	fallen: boolean;
	/** On the way over something that stands between them and the bank. */
	climb: Climb | null;
	/** Steps the heir has pushed at it. */
	pushed: number;
	/** Seconds to the next tremor. */
	tremor: number;
	/** Times the wave has thrown gold up ahead of it, and seconds to the next. */
	flung: number;
	fling: number;
	/** Seconds since the heir was last on the bed. */
	out: number;
	/** Got out with the crest at their heels: steps of the slow moment left, or null before it. */
	slow: number | null;
}

const WAVE_ID = 'ebb:wave';
const CHEST_ID = 'ebb-wreck';
/** The share of the room's mist left while the bed is bare: it lies low, and would grey over the wreck, the gold and the way out. */
const MIST = 0.3;
/** The heir's edge light on the mud: the village's, so their red and green read as they do there. The river's own, on dark ground, turns them orange. */
const EDGE = { strength: 1.7, power: 2.1 };

/**
 * ebb/ (#588): the river draws back. In a room whose river runs its whole length, the water drains
 * away and leaves the bed bare, with a wreck on it; a few seconds later it comes back as a wave.
 */
export function createEbbSystem(): GameSystem {
	let ctx: GameContext;
	let art: Promise<typeof EbbArt | null> | null = null;
	let stage: Stage | null = null;
	/** The room it may happen in, while the heir is there. */
	let armed: { roomId: RoomId; stateId: RoomStateId } | null = null;
	let ebb: Ebb | null = null;
	/** Rises with every room, so art that lands late isn't put up in the next one. */
	let visit = 0;
	let level = 0;
	let quiet = 0;
	let reading = 0;
	/** Game time since the last frame. */
	let passed = 0;
	let step = 0;
	const cinematics = new Set<string>();
	let card = false;
	let bodies: RAPIER.Collider[] = [];
	let offChest: (() => void) | null = null;
	/** What the wave left on the bank, for the rest of this life. */
	let left: Group | null = null;
	/** The heir's edge light and the mist as the room has them, while the event sets its own. */
	let rim: { strength: number; power: number; mist: number; haze: number } | null = null;
	let lit = 0;

	const slice = () => ctx.kingdom.slice<EbbSlice>('ebb', () => ({ last: null, seen: {} }));
	const heir = () => ctx.entities.player;
	const health = () => ctx.entities.damageables.get('player')?.health ?? 0;
	const held = () => card || cinematics.size > 0 || (!heir()?.controllable && !ebb?.carry);

	function say(id: string, durationMs = 2600): void {
		const p = heir()?.position;
		ctx.bus.emit('bark:show', { id, text: t(id), speaker: null, position: p ? { x: p.x, y: 2.2, z: p.z } : null, durationMs, channel: 'bark' });
	}
	const sounds = (x: number, z: number, strength: number) => ({ position: { x, y: 0, z }, strength });

	/** Whether the river may go now: the room is quiet, and the heir near enough to see it, with nothing else to do. */
	function ready({ roomId, stateId }: NonNullable<typeof armed>): boolean {
		const p = heir()?.position;
		if (!p || !stage?.warm || held() || reading > 0 || health() <= 0) return false;
		const room = ROOMS[roomId]!;
		if (p.z > EBB.from || room.doors.some((d) => Math.hypot(arrival(room, d).x - p.x, arrival(room, d).z - p.z) < EBB.doorGap)) return false;
		if (ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === roomId && d.health > 0)) return false;
		return !!reachOf(roomId, stateId) && !ctx.entities.interactables.all().some((i) => i.roomId === roomId && i.enabled() && Math.hypot(i.position().x - p.x, i.position().z - p.z) <= i.radius);
	}

	function begin({ roomId, stateId }: NonNullable<typeof armed>): void {
		armed = null;
		const { generation } = ctx.kingdom.get();
		ebb = { roomId, stateId, clock: new EbbClock(reachOf(roomId, stateId)!), opened: false, hurt: false, carry: null, fallen: false, climb: null, pushed: 0, tremor: 0, flung: 0, fling: 0, out: Infinity, slow: null };
		slice().last = generation;
		// Saved now, so a reload in the middle of it isn't a second one.
		ctx.kingdom.save();
		ctx.bus.emit('surprise:warned', { event: 'ebb', roomId, seconds: EBB.hush });
		ctx.bus.emit('surprise:started', { event: 'ebb', roomId, generation });
		say('ebb.quiet');
	}

	function bare(e: Ebb): void {
		const { wreck, chest } = EBB_ROOMS[e.roomId]!;
		const { rapier, world } = ctx.physics;
		const solid = (hx: number, hz: number, at: { x: number; z: number }, yaw: number, stops = 0xffff) =>
			world.createCollider(
				rapier.ColliderDesc.cuboid(hx, 0.6, hz).setTranslation(at.x, 0.6, at.z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setCollisionGroups(groups(Layer.static, stops)),
			);
		bodies = [solid(2.6, 0.7, wreck, 0.14), solid(0.5, 0.35, chest, -0.25)];
		// The far bank is a wall of wet mud: standing up on it would look safe, and isn't. Coins may land there.
		const { x0, x1, z0 } = e.clock.reach;
		for (let x = x0 + 0.25; x < x1; x += 0.5) {
			const half = (stage!.foot(x) - z0 + 1) / 2;
			bodies.push(solid(0.25, half, { x, z: z0 - 1 + half }, 0, 0xffff & ~Layer.pickup));
		}
		ctx.entities.ground = stage!.ground;
		ctx.entities.washed = (at) => (onBed(at, e.clock.reach) ? washedTo(at, e.roomId, e.stateId) : { x: at.x, z: at.z });
		ctx.bus.emit('river:drained', { roomId: e.roomId, drained: true, bed: e.clock.reach, gold: [WAVE_ID, `${e.roomId}:${CHEST_ID}`] });
		const at = { x: chest.x, y: 0, z: chest.z };
		offChest = ctx.entities.interactables.add({
			id: `${e.roomId}:${CHEST_ID}`,
			roomId: e.roomId,
			radius: 1.5,
			prompt: 'prompt.open',
			position: () => at,
			enabled: () => !e.opened && e.clock.phase === 'open',
			interact: () => open(e),
		});
		// A trail of it down the bed, so the wreck is worth the run before it is reached.
		const rng = new Rng(ctx.kingdom.get().seed + 588);
		const { reach } = e.clock;
		const piles = Array.from({ length: EBB.strewn }, (_, i) => ({ position: { x: chest.x - 1.3 - i * 1.05, y: 0, z: chest.z + rng.range(-0.8, 0.9) }, value: 1 })).filter((p) => onBed(p.position, reach, -0.3));
		ctx.bus.emit('loot:strew', { sourceId: WAVE_ID, piles, settle: EBB.draw });
	}

	function open(e: Ebb): void {
		if (e.opened) return;
		e.opened = true;
		const { chest } = EBB_ROOMS[e.roomId]!;
		const position = { x: chest.x, y: 0, z: chest.z };
		ctx.bus.emit('chest:opened', { chestId: CHEST_ID, kind: 'normal', roomId: e.roomId, position });
		ctx.bus.emit('loot:strew', { sourceId: `${e.roomId}:${CHEST_ID}`, piles: scatter(e, position), settle: 1 });
		e.clock.hurry();
	}

	/** Some of the chest's gold flies down the bed, away from the wave: every coin of it is a step further from the bank. */
	function scatter(e: Ebb, from: { x: number; z: number }) {
		const { x0, z0 } = e.clock.reach;
		const rng = new Rng(ctx.kingdom.get().seed + 589);
		const n = EBB.thrown / 2;
		return Array.from({ length: n }, (_, i) => ({
			position: { x: from.x, y: 0.9, z: from.z },
			value: 2,
			to: { x: from.x - 1.6 + ((x0 + EBB.shy - from.x + 1.6) * i) / (n - 1), z: z0 + rng.range(1.5, 2.6) },
		}));
	}

	/** The rest rides on the wave, which throws it up and out in front as it comes: the best of it goes to whoever is still down there. */
	function fling(e: Ebb, dt: number): void {
		if (!e.opened || e.flung >= EBB.flung) return;
		e.fling -= dt;
		if (e.fling > 0) return;
		e.fling = EBB.flingEvery;
		const { reach } = e.clock;
		const rng = new Rng(ctx.kingdom.get().seed + 590 + e.flung++);
		const z = reach.z0 + rng.range(1.2, 2.4);
		const x = crestAt(e.clock.head(), z, reach);
		// To where a heir on the bed will be when it lands, running or not.
		const p = heir();
		const lands = p && onBed(p.position, reach) ? p.position.x + Math.min(0, p.velocity.x) * EBB.flies : x - EBB.ahead;
		const to = { x: Math.max(reach.x0 + EBB.shy, x - EBB.furthest, Math.min(x - 2.5, lands)), z };
		if (to.x > x - 2) return;
		ctx.bus.emit('loot:strew', { sourceId: WAVE_ID, piles: [{ position: { x: x - 0.4, y: 2.3, z }, value: EBB.bold, to }], settle: 0.45 });
	}

	/** What the camera frames: the bed from bank to bank, low and close as the wave rears up, then the heir, the crest and the way ahead. */
	function frame(e: Ebb): View | null {
		const { phase, reach } = e.clock;
		if (phase === 'hush' || phase === 'settle') return null;
		const z = (reach.z0 + reach.z1) / 2 + 0.9;
		// At the west end the heir comes nearer the middle, so the shut door there is in the picture before they run at it.
		const west = Math.max(0, Math.min(1, (reach.x0 + 6 - (heir()?.position.x ?? 0)) / 3));
		const ahead = 0.55 - 0.18 * west;
		const view = (pitchDeg: number, distance: number, lead: number, beside: View['beside'] = null): View => ({ ...(prefersReducedMotion() ? { pitchDeg: 52, distance: 16.5 } : { pitchDeg, distance }), lead, z, beside, ahead });
		if (phase === 'draw' || phase === 'open') return view(41, 13, 0);
		const crest = Math.max(reach.x0, Math.min(reach.x1 - 0.5, e.clock.head() + EBB.lag / 2));
		const first = phase === 'roar' || e.clock.t < EBB.rear;
		return first ? view(33, 12.5, 2, { x: crest, z: reach.z0 + 1.5, height: 3, half: 2 }) : view(36, 12.5, -1.5, { x: crest, z: reach.z0 + 1.5, height: 3, half: 2 });
	}

	/** The river has its bed back: nothing walks on it any more. */
	function cover(): void {
		for (const b of bodies) ctx.physics.world.removeCollider(b, false);
		bodies = [];
		offChest?.();
		offChest = null;
		ctx.entities.view = null;
		ctx.entities.hurried = false;
		if (ebb) ctx.bus.emit('doors:shut', { roomId: ebb.roomId, shut: false });
		if (ctx.entities.ground) {
			ctx.entities.ground = null;
			ctx.entities.washed = null;
			if (ebb) ctx.bus.emit('river:drained', { roomId: ebb.roomId, drained: false });
		}
		const p = heir();
		if (p) {
			p.lift = 0;
			p.object.rotation.z = 0;
		}
	}

	function end(won: boolean): void {
		if (!ebb) return;
		const { carry, fallen } = ebb;
		if (!fallen) finish(ebb, won);
		cover();
		ebb = null;
		const p = heir();
		if (carry && p && health() > 0) p.controllable = true;
	}

	function finish({ roomId, clock }: Ebb, won: boolean): void {
		// loot/ gathers up what lies about as the heir leaves or dies. What lies on the bed is the river's until it has come and gone.
		if (ctx.entities.ground) ctx.bus.emit('loot:wash', clock.reach);
		ctx.bus.emit('surprise:ended', { event: 'ebb', roomId, generation: ctx.kingdom.get().generation, won });
	}

	/** The heir has died: the bed stays bare under them until the next one sets out. The wave never comes down on a body. */
	function fall(e: Ebb): void {
		finish(e, false);
		e.fallen = true;
		ctx.entities.view = null;
		ctx.entities.hurried = false;
		ctx.bus.emit('doors:shut', { roomId: e.roomId, shut: false });
		const p = heir();
		if (!p) return;
		// Caught already, or on the way over something: they come down where that was taking them.
		const to = e.carry?.to ?? e.climb?.to;
		e.carry = e.climb = null;
		if (to) {
			p.teleport({ x: to.x, y: 0, z: to.z });
			p.object.rotation.z = 0;
			p.lieDown?.();
		}
		p.lift = ctx.entities.ground?.(p.position.x, p.position.z) ?? 0;
		if (e.clock.phase === 'settle') cover();
	}

	function enter(e: Ebb, phase: Phase): void {
		const still = prefersReducedMotion();
		const shake = (strength: number, durationMs: number) => still || ctx.bus.emit('fx:shake', { strength, durationMs });
		const { reach } = e.clock;
		const mid = (reach.z0 + reach.z1) / 2;
		if (phase === 'draw') {
			bare(e);
			shake(0.2, 700);
			ctx.bus.emit('fx:sound', { cue: 'river-seal-crack', ...sounds(0, mid, 0.8) });
		} else if (phase === 'roar') {
			ctx.entities.hurried = true;
			// Nobody runs out of the room by mistake, on their way out of the river.
			ctx.bus.emit('doors:shut', { roomId: e.roomId, shut: true, line: 'ebb.stay' });
			const p = heir()?.position;
			say(p && onBed(p, reach, 0.3) ? 'ebb.roar' : 'ebb.roar.lawn', 2200);
			ctx.bus.emit('fx:sound', { cue: 'boom', ...sounds(reach.x1, mid, 0.8) });
			ctx.bus.emit('fx:rumble', { strong: 0.3, weak: 0.6, durationMs: EBB.roar * 1000 });
		} else if (phase === 'wave') {
			ctx.bus.emit('fx:sound', { cue: 'troll-fall', ...sounds(reach.x1, mid, 1) });
			ctx.bus.emit('fx:sound', { cue: 'river-seal-crack', ...sounds(reach.x1, mid, 1) });
			shake(0.45, 900);
		} else if (phase === 'settle') {
			ctx.bus.emit('fx:sound', { cue: 'troll-fall', ...sounds(reach.x0, mid, 0.6) });
			// Whoever is still on their way to the bank gets there first.
			if (!e.carry && !e.climb) cover();
			if (left) left.visible = true;
			if (!e.hurt) say(e.opened ? 'ebb.took' : 'ebb.back');
		}
	}

	/** Hold on towards the bank and nothing that stands in the way stops the heir: they go over it. The wave can't have them once they are on their way up. */
	function climbing(e: Ebb, dt: number): boolean {
		const p = heir()!;
		if (!e.climb) {
			const { reach } = e.clock;
			const push = ctx.input.move().y > 0.35 && p.velocity.z < 1 && !p.dashing && onBed(p.position, reach);
			e.pushed = push ? e.pushed + 1 : 0;
			// Whoever stood in the shallows over there as the water went comes down off the face.
			const perched = onBed(p.position, reach) && p.position.z < stage!.foot(p.position.x) + 0.15;
			if (!perched && (e.pushed < (e.clock.hurried ? CLIMB.pressed : CLIMB.unhurried) || !blocked(ctx, p.position))) return false;
			const to = beyond(ctx, p.position, reach, ROOMS[e.roomId]!.size.width / 2);
			// With time to spare, only onto the bank: a push at the wreck's chest is a push at the chest.
			if (!to || (!perched && !e.clock.hurried && onBed(to, reach))) return false;
			e.climb = new Climb({ x: p.position.x, z: p.position.z }, to);
			e.pushed = 0;
		}
		// player/ has moved them already this step, and this has the last word. They stay `controllable`: the on-screen controls go when they aren't.
		const { from, to } = e.climb;
		const at = e.climb.step(dt);
		p.teleport({ x: at.x, y: 0, z: at.z });
		const ground = (s: { x: number; z: number }) => stage?.ground(s.x, s.z) ?? 0;
		p.lift = ground(from) + (ground(to) - ground(from)) * at.k + at.up;
		p.facing.set(to.x - from.x, 0, to.z - from.z).normalize();
		// Their legs keep going.
		p.velocity.copy(p.facing).multiplyScalar(CLIMB.speed);
		if (at.done) e.climb = null;
		return true;
	}

	function seize(e: Ebb): void {
		const p = heir()!;
		const from = { x: p.position.x, z: p.position.z };
		e.carry = { from, to: washedTo(from, e.roomId, e.stateId), t: 0, hurts: !e.hurt };
		e.hurt = true;
		e.climb = null;
		p.controllable = false;
		stage?.splash(from.x, 1, from.z, 1.6);
		ctx.bus.emit('fx:sound', { cue: 'troll-fall', ...sounds(from.x, from.z, 0.8) });
		if (!prefersReducedMotion()) ctx.bus.emit('fx:shake', { strength: 0.55, durationMs: 380 });
	}

	/** Rolled over in the wave and thrown up on the bank. It hurts as they land, so what they spill lies where they can reach it. */
	function carried(e: Ebb, dt: number): void {
		const c = e.carry!;
		const p = heir()!;
		c.t = Math.min(1, c.t + dt / EBB.carried);
		const k = c.t;
		p.teleport({ x: c.from.x + (c.to.x - c.from.x) * k, y: 0, z: c.from.z + (c.to.z - c.from.z) * k * k });
		// Up the face to just under the lip, head over heels, and down with it on the bank.
		p.lift = (stage?.crest((e.clock.reach.z0 + e.clock.reach.z1) / 2) ?? 2) * 0.72 * Math.sin(Math.PI * k ** 0.7);
		if (!prefersReducedMotion()) p.object.rotation.z = 2 * Math.PI * k;
		if (k < 1) return;
		e.carry = null;
		p.lift = 0;
		p.object.rotation.z = 0;
		p.facing.set(0, 0, 1);
		p.controllable = true;
		stage?.splash(c.to.x, 0.2, c.to.z, 0.8);
		ctx.bus.emit('fx:impact', { position: { x: c.to.x, y: 0, z: c.to.z }, strength: 0.6, kind: 'land' });
		const taken = ctx.settings.get().damageTaken;
		const hearts = toll(health(), taken);
		if (!c.hurts || hearts <= 0) return;
		ctx.bus.emit('enemy:attack', { id: WAVE_ID, origin: { x: c.to.x, y: 0.5, z: c.to.z }, direction: { x: 0, y: 0, z: 1 }, radius: 0.6, damage: hearts / taken, knockback: 0 });
	}

	function run(e: Ebb, dt: number): void {
		if (e.fallen || held()) return;
		const entered = e.clock.step(dt);
		if (!entered) return end(!e.hurt);
		for (const phase of entered) enter(e, phase);
		const p = heir();
		if (!p || !ctx.entities.ground) return;
		const { clock } = e;
		ctx.entities.view = frame(e);
		if (clock.phase === 'settle') {
			if (e.carry) carried(e, dt);
			else if (e.climb) climbing(e, dt);
			if (!e.carry && !e.climb) cover();
			return;
		}
		if (e.carry) return carried(e, dt);
		const head = clock.head();
		if (!climbing(e, dt)) p.lift = stage?.ground(p.position.x, p.position.z) ?? 0;
		if (clock.hurried) {
			// The ground shakes harder the nearer it is.
			e.tremor -= dt;
			if (e.tremor <= 0 && !prefersReducedMotion()) {
				e.tremor = 0.22;
				const far = Math.abs(crestAt(head, p.position.z, clock.reach) - p.position.x);
				ctx.bus.emit('fx:shake', { strength: clock.phase === 'roar' ? 0.08 + 0.16 * clock.k : 0.16 + 0.3 * Math.max(0, 1 - far / 9), durationMs: 260 });
			}
		}
		if (clock.phase !== 'wave') return;
		const { x0, x1, z0, z1 } = clock.reach;
		ctx.bus.emit('loot:wash', { x0: Math.max(x0, head + EBB.lag), x1, z0, z1: z1 - 0.2 });
		fling(e, dt);
		if (!(e.climb && !onBed(e.climb.to, clock.reach)) && caught(p.position, head, clock.reach)) return seize(e);
		escape(e, dt);
	}

	/** Only just out as the crest goes by: it breaks over them, and time drags for a moment. */
	function escape(e: Ebb, dt: number): void {
		const { position } = heir()!;
		const { reach } = e.clock;
		e.out = onBed(position, reach) ? 0 : e.out + dt;
		const gap = crestAt(e.clock.head(), reach.z1, reach) - position.x;
		if (e.slow === null && !e.hurt && e.out > 0 && e.out < EBB.justOut && gap > 0 && gap < EBB.close && position.z < reach.z1 + EBB.reaches) {
			e.slow = EBB.drag;
			if (!prefersReducedMotion()) stage?.drench(position.x, position.z);
			ctx.bus.emit('fx:rumble', { strong: 0.6, weak: 0.4, durationMs: 260 });
		}
		if (!e.slow) return;
		e.slow--;
		ctx.bus.emit('fx:hitstop', { frames: 2 });
	}

	/** Set the heir's edge light and thin the mist while the bed is bare. */
	function light(dt: number): void {
		const on = !!ebb && !!ctx.entities.ground;
		if (!on && !rim) return;
		rim ??= { strength: RIM.rimStrength.value, power: RIM.rimPower.value, mist: ATMOSPHERE.atmMist.value.x, haze: ATMOSPHERE.atmMist.value.z };
		lit = Math.min(1, Math.max(0, lit + (on ? dt : -dt) / 0.8));
		RIM.rimStrength.value = rim.strength + (EDGE.strength - rim.strength) * lit;
		RIM.rimPower.value = rim.power + (EDGE.power - rim.power) * lit;
		thin(1 - (1 - MIST) * lit);
		if (!on && lit === 0) rim = null;
	}
	function thin(share: number): void {
		ATMOSPHERE.atmMist.value.x = rim!.mist * share;
		ATMOSPHERE.atmMist.value.z = rim!.haze * share;
	}
	/** Before the next room lights itself. */
	function unlight(): void {
		if (!rim) return;
		RIM.rimStrength.value = rim.strength;
		RIM.rimPower.value = rim.power;
		thin(1);
		rim = null;
		lit = 0;
	}

	/** Planks and a fish on the bank, for the life the river came back in. */
	function strew(kit: typeof EbbArt, roomId: RoomId, stateId: RoomStateId, shown: boolean): void {
		left = kit.leavings(strandedAt(roomId, stateId), ctx.kingdom.get().seed + 591);
		left.visible = shown;
		ctx.scene.add(left);
	}
	function clearAway(): void {
		left?.removeFromParent();
		left?.traverse((o) => o instanceof Mesh && o.geometry.dispose());
		left = null;
	}

	/** Fetch what it is drawn with, and queue its shaders. */
	function load(): Promise<typeof EbbArt | null> {
		return (art ??= import('@art/kit/river/ebb/index').then(
			(m) => {
				ctx.shaders?.add(() => ebbFirsts(m));
				return m;
			},
			// Offline: the river just runs.
			() => ((art = null), null),
		));
	}

	/** Put the stage up in this room, out of sight, so that nothing is built when the river goes. */
	function prepare(roomId: RoomId, stateId: RoomStateId, over = false): void {
		const reach = reachOf(roomId, stateId);
		if (!reach || !ctx.renderer) return;
		const mine = visit;
		void load().then((kit) => {
			if (!kit || mine !== visit || stage) return;
			clearAway();
			strew(kit, roomId, stateId, over);
			if (over) return;
			const room = ROOMS[roomId]!;
			const state = room.states[stateId] ?? room.states.base;
			stage = createStage(ctx, kit, EBB_ROOMS[roomId]!, reach, state.blocks.filter((b) => b.kind === 'plank'), ctx.kingdom.get().seed);
			stage?.setLevel(level);
			if (!stage) return;
			armed = { roomId, stateId };
			ctx.bus.emit('doors:ready', { roomId });
		});
	}

	return {
		id: 'ebb',
		init(c) {
			ctx = c;
			registerStrings({
				'ebb.quiet': 'The river has gone quiet.',
				'ebb.roar': 'It is coming back. Get to the bank!',
				'ebb.roar.lawn': 'It is coming back.',
				'ebb.stay': 'Not now. The river is coming.',
				'ebb.took': 'The river takes back its bed, but not its gold.',
				'ebb.back': 'The river has come back.',
			});
			c.bus.on('room:entered', ({ roomId, stateId }) => {
				if (!EBB_ROOMS[roomId]) return;
				const s = slice();
				const { generation } = c.kingdom.get();
				const now = due(s, roomId, generation);
				s.seen[roomId] = (s.seen[roomId] ?? 0) + 1;
				if (now) prepare(roomId, stateId);
				else if (s.last === generation) prepare(roomId, stateId, true);
				// The next visit may be the one.
				else if (c.renderer) void load();
			});
			c.bus.on('room:exited', () => {
				visit++;
				armed = null;
				quiet = 0;
				end(false);
				unlight();
				clearAway();
				stage?.dispose();
				stage = null;
			});
			// An ambush is about to spring here: the river stays put for this visit.
			c.bus.on('surprise:warned', ({ event }) => void (event === 'ebb' || (armed = null)));
			// surprises/ does the same when the river draws back.
			c.bus.on('surprise:started', ({ event, generation }) => {
				if (event === 'ebb') return;
				armed = null;
				slice().other = generation;
				c.kingdom.save();
			});
			c.bus.on('player:died', () => ebb && fall(ebb));
			c.bus.on('cinematic:started', ({ id }) => cinematics.add(id));
			c.bus.on('cinematic:ended', ({ id }) => cinematics.delete(id));
			// One cut short by a death never sends its end.
			c.bus.on('run:started', () => {
				cinematics.clear();
				// A family that has seen this river run can meet it: have it ready long before the heir is there.
				if (ctx.renderer && Object.values(slice().seen).some((n) => n >= 1)) void load();
			});
			c.bus.on('generation:started', () => (card = !c.options?.skipIntro));
			c.bus.on('intro:finished', () => (card = false));
			c.bus.on('quality:changed', (q) => {
				level = q.level;
				stage?.setLevel(level);
			});
			const read = () => void (reading = EBB.reading);
			c.bus.on('chest:opened', read);
			c.bus.on('item:granted', read);
			c.debug.expose('ebb', () => ({
				armed: armed?.roomId ?? null,
				phase: ebb?.clock.phase ?? null,
				t: ebb?.clock.t ?? 0,
				head: ebb?.clock.head() ?? null,
				opened: ebb?.opened ?? false,
				hurt: ebb?.hurt ?? false,
				close: ebb ? ebb.slow !== null : false,
				carried: !!ebb?.carry,
				climbing: !!ebb?.climb,
				stage: stage?.stats() ?? null,
				...slice(),
			}));
			/** Arm it in this room now, or with `now`, start it whatever the heir is doing. For specs and captures. */
			c.debug.action('armEbb', (() => {
				const roomId = c.entities.currentRoomId;
				if (roomId && EBB_ROOMS[roomId] && !stage) prepare(roomId, c.kingdom.room(roomId).stateId);
			}) as never);
			c.debug.action('startEbb', (() => armed && begin(armed)) as never);
		},
		update(dt) {
			passed += dt;
			step = dt;
			reading = Math.max(0, reading - dt);
			if (ebb) return run(ebb, dt);
			if (!armed) return;
			quiet = ready(armed) ? quiet + dt : 0;
			if (quiet >= EBB.quiet) begin(armed);
		},
		frame(alpha, realDt) {
			light(realDt);
			if (stage) {
				// Drawn between steps, so the wave runs smoothly on a fast screen.
				const on = ebb && !ebb.fallen && !held() ? alpha * step : 0;
				const p = heir()?.position ?? null;
				stage.frame(passed, ebb && { phase: ebb.clock.phase, t: ebb.clock.t + on, k: ebb.clock.k, head: ebb.clock.head(on), opened: ebb.opened, heir: p, still: prefersReducedMotion() });
			}
			passed = 0;
		},
		dispose() {
			end(false);
			unlight();
			clearAway();
			stage?.dispose();
			stage = null;
		},
	};
}
