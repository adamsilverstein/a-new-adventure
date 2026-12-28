import type RAPIER from '@dimforge/rapier3d-compat';
import { Mesh, type Object3D, Vector3 } from 'three';
import type { GameContext, GameSystem } from '@core/context';
import type { Damageable, HitInfo } from '@core/entities';
import type { GuardianMemory } from '@core/kingdom';
import { clearNow } from '@core/in-the-clear';
import { groups, Layer } from '@core/physics';
import type { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { GuardianDisposition, GuardianOutcome, RoomId } from '@core/types';
import { RIVER_OPEN, ROOMS, type BlockDef, type PropDef, type RoomDef, type SpawnDef } from '../world/rooms';
import { breakPlank, buildArena, clearProp, collide, inRect, planksNear, type Arena, type Rect } from './arena';
import {
	befriendFighter,
	createFighter,
	fallFighter,
	fighterFighting,
	fighterOpened,
	guardFighter,
	hitFighter,
	isTroll,
	keepOffHeir,
	kneelFighter,
	provokeFighter,
	restSpot,
	stepFighter,
	tellProgress,
	type Fighter,
	type FighterAction,
} from './fighter';
import { dispositionFor, formFor, giftFor, judgeHit, normaliseMemory, recordMeeting, recordOutcome, tollFor } from './memory';
import { barredSealLine, DECK_BAR, DEV_DECK, GIFT_SHOT, KNEEL_GRACE, SEAL_ANSWER, SEAL_KEEPERS, SEAL_NEXT, sealCaption, TALK, TOLLS } from './tuning';
import { ENTRANCE_BEATS, ENTRANCE_ID, entranceAt, entranceFor, entranceShot, type Entrance } from './entrance';
import { FALL_ID, fallBeats, fallKind, fallLasts, type Fall, fallShot, lyingAt, planFall, turnAt, underBody } from './fall';
import { GIFT_BEATS, giftAt } from './gift';
import { createScenery, type Scenery } from './scenery';
import { createTitle, type Title } from './title';
import { fixed, hidden, huntDue, huntFloor, startHunt } from './hunt';
import { SHOWS } from './hunt-view';
import { dimAir } from '@art/look/air';
import { waveGrass } from '@art/kit/living/wave';
import { prefersReducedMotion } from '@core/motion';
import { MERCY_MOTION } from './mercy';
import { landing, LANDING_OPENS } from './troll';
import { loadTrollKit } from './troll-body';
import { createTrollView, type TrollView } from './troll-view';
import { BEATS, backOff, SEAL_SHOT, SEAL_STAND, WAY, changedRooms, lineAt, wayAt, type ChangedRoom } from './cinematic';
import { createSurge, besideBridge, greatSurge, newSurgeTurn, type Surge } from './surge';
import { createSealView, STONE_LANDS_MS, type SealGate, type SealView } from './seal-view';
import { type Bloom, createBloom } from './bloom';
import { createGuardianView, prepareGuardianModels, type GuardianView } from './views';

/** Body centre height, for event positions. */
const BODY_Y = 1;
/** Height of the body's collider: taller than the heir, who only walks into it. */
const SOLID_HEIGHT = 2;
/** Dash strikes and finishers hit this hard or harder; they break poise twice as fast. */
const HEAVY_KNOCKBACK = 12;

interface Guardian {
	/** Damageable and event id, `roomId:spawnId`. */
	id: string;
	/** The spawn id, which keys `kingdom.guardians`. */
	guardianId: string;
	roomId: RoomId;
	disposition: GuardianDisposition;
	/** The generation it met. */
	metBy: number;
	brain: Fighter;
	view: GuardianView;
	/** Its fight floor (the troll's deck): leaving it while it kneels spares it. Without one, leaving the room does. */
	floor: Rect | null;
	/** The heir was on `floor` last step, so stepping off it can be told from never having stepped on. */
	heirOnFloor: boolean;
	body: Damageable | null;
	unregister: (() => void) | null;
	/** Unregisters its talk interactable (the troll's), or null for one that doesn't talk. */
	unregisterTalk: (() => void) | null;
	/** Last frame's position, for the walk cycle. */
	px: number;
	pz: number;
	/** Its body, solid to the heir's walk (#518): moved with the brain, gone once it falls. Null without physics. */
	solid: RAPIER.Collider | null;
	/** The entrance this heir is owed (#635), or null: they have met it, or it means them no harm. */
	entrance: Entrance | null;
	/** Flowers for where it lies if it is slain, and seconds since it fell. None for the troll, on its boards. */
	bed: Bloom | null;
	fallenFor: number;
	/** How it comes to lie, once slain. */
	fall: Fall | null;
	/** Its body has hit the ground. */
	landed: boolean;
}

interface Seal {
	sealId: string;
	roomId: RoomId;
	view: SealView;
	x: number;
	z: number;
	/** ms since this seal's break started, or null while whole. Large for one broken before the heir walked in. */
	breakMs: number | null;
	/** ms since its break's show ended (played or skipped): the caption is up and the way on is lit. Null otherwise. */
	afterMs: number | null;
	/** `ctx.time.elapsed` when it last answered a heir its keeper bars, so a mashed key says the line once. */
	answeredAt: number;
	unregister: () => void;
}

/** The seal-break cinematic while it plays (#71). */
interface Show {
	ms: number;
	lines: { room: ChangedRoom; text: string }[];
	fired: Set<string>;
	/** Where an heir too close to the stone stood as it began, while they back off its base. */
	from: { x: number; z: number } | null;
}

/** A guardian's toll post in the current room (the troll's): interact pays, through loot/'s pouch. */
interface Toll {
	guardianId: string;
	roomId: RoomId;
	coins: number;
	x: number;
	z: number;
	/** The `pouch:spend` request loot/ hasn't answered yet, so one press pays once. */
	pending: string | null;
	unregister: () => void;
}

/**
 * The heir came in with a move held and the troll on guard (#334): its deck is
 * barred until they let go or turn, so the door never starts the fight for them.
 */
interface Hold {
	/** The move held on arrival. */
	move: { x: number; y: number };
	bars: RAPIER.Collider[];
	/** Seconds left once the move is let go, or null while it is held: the heir's run dies away against the bars first. */
	ends: number | null;
}

/** Where the gift lands: about the heir's hands. */
const GIFT_HANDS_Y = 1;
/** The flowers a slain stag or fawn lies among, and how fast they spread, metres a second. */
const BED = { radius: 2.7, count: 130, clear: 0.3, size: 1.15, colours: [0xfff6e6, 0xf2f2ff, 0xd8434a, 0xffd873] } as const;
const BED_SPEED = 2;
/** breakMs for a seal broken in an earlier visit: past every beat. */
const SPENT = 1e6;

/** Private, per kingdom: how this generation's encounter ended, and which generations fought. */
interface Slice {
	resolved: Record<string, { generation: number; outcome: GuardianOutcome }>;
	fought: Record<string, number>;
	/** What is left of a guardian this heir walked out on, and whether its hunt was over (#748). Missing in older saves. */
	wounds?: Record<string, { generation: number; health: number; hunted: boolean }>;
}

/** One of everything drawn only at a guardian or a seal, for its shaders to be built before the heir gets there. */
const guardianFirsts = (): (() => Object3D)[] => [
	() => createGuardianView('old-stag').group,
	() => createBloom({ ...BED, allows: () => true }).group,
	() => createSealView().group,
];

/**
 * guardian/ (#65): the forest seal guardian. The Old Stag fights until it is
 * brought low, then kneels: walk out of the glade to spare it, or strike once
 * more to slay it. The kingdom remembers: a spared stag lets later heirs pass,
 * a slain one leaves its fawn to guard the glade, warier and harder. The seal
 * stone breaks only once this generation has resolved its guardian.
 */
export function createGuardianSystem(rooms: Record<string, RoomDef> = ROOMS): GameSystem {
	let ctx: GameContext;
	let rng: Rng;
	let guardian: Guardian | null = null;
	let seal: Seal | null = null;
	let toll: Toll | null = null;
	/** Its shaders are in the queue to be built ahead. */
	let queued = false;
	/** Toll requests sent this session, for unique request ids. */
	let tollRequests = 0;
	/** The gift shot while it plays: the troll is handing its gift over. */
	let gift: { g: Guardian; itemId: string; ms: number; granted: boolean } | null = null;
	/** The guardian coming on, while its shot plays: `ms` into the full one. */
	let entrance: { g: Guardian; plan: Entrance; ms: number; struck: boolean; nameless: boolean; scenery: Scenery | null } | null = null;
	let title: Title | null = null;
	/** The river beside the bridge, which breaks as the club sticks (#778), and which clubs of this fight have had the great wave. */
	let surge: Surge | null = null;
	let surgeTurn = newSurgeTurn();
	let level = 0;
	/** The dark bands over a fall or a breaking seal, which put the hearts and the key hints away too. `end`: ms until the camera leaves. */
	let bands: { id: string; ms: number; end: number } | null = null;
	let arena: Arena | null = null;
	/** The guardian in a fight with the heir, as last told on `guardian:fighting`. */
	let fighting: { guardianId: string; roomId: RoomId } | null = null;
	/** A friendly guardian the heir just walked away from; passing counts if the next room holds its seal. */
	let leftFriendly: { guardianId: string; roomId: RoomId } | null = null;
	let heirDown = false;
	let hold: Hold | null = null;
	/** `roomId:propId` of props smashed this run, so a broken bramble no longer stops a charge. */
	const smashed = new Set<string>();
	let show: Show | null = null;
	/** What the family changed, a line at a time as the seal breaks. */
	let caption: HTMLDivElement | null = null;
	/** Pixels of the dark band it needs. */
	let foot = 0;

	const slice = (): Slice => ctx.kingdom.slice<Slice>('guardian', () => ({ resolved: {}, fought: {} }));
	const generation = () => ctx.kingdom.get().generation;

	function memory(guardianId: string): GuardianMemory {
		let m: GuardianMemory | undefined;
		ctx.kingdom.update((s) => {
			m = s.guardians[guardianId] = normaliseMemory(s.guardians[guardianId]);
		});
		return m!;
	}

	function resolvedNow(guardianId: string): GuardianOutcome | null {
		const r = slice().resolved[guardianId];
		return r && r.generation === generation() ? r.outcome : null;
	}

	function resolve(guardianId: string, roomId: RoomId, outcome: GuardianOutcome): void {
		if (resolvedNow(guardianId)) return;
		recordOutcome(memory(guardianId), outcome, { generation: generation(), heirName: ctx.kingdom.get().heir.name });
		slice().resolved[guardianId] = { generation: generation(), outcome };
		ctx.kingdom.save();
		const sealId = Object.keys(SEAL_KEEPERS).find((id) => SEAL_KEEPERS[id] === guardianId);
		ctx.bus.emit('guardian:resolved', { guardianId, roomId, outcome, generation: generation(), ...(sealId ? { seal: { id: sealId, broken: sealBroken(sealId) } } : {}) });
	}

	/** Tell when a fight starts and ends. A kneeling guardian is still one: the heir has yet to settle it. */
	function tellFight(g: Guardian | null): void {
		const state = g?.brain.state;
		const on = !!g && g.disposition !== 'friendly' && state !== 'guard' && state !== 'friendly' && state !== 'fallen';
		if (on === !!fighting) return;
		const about = on ? { guardianId: g!.guardianId, roomId: g!.roomId } : fighting!;
		fighting = on ? about : null;
		ctx.bus.emit('guardian:fighting', { ...about, on });
	}

	function markFought(g: Guardian): void {
		const s = slice();
		if (s.fought[g.guardianId] === generation()) return;
		s.fought[g.guardianId] = generation();
		memory(g.guardianId).fought++;
		ctx.kingdom.save();
	}

	/** The heir walks out on a fight: it keeps its wounds for as long as they live. */
	function keepWounds(g: Guardian): void {
		const { body, brain } = g;
		if (!body || body.health >= body.maxHealth || !fighterFighting(brain)) return;
		(slice().wounds ??= {})[g.guardianId] = { generation: g.metBy, health: body.health, hunted: !isTroll(brain) && brain.hunted && !brain.hunt };
		ctx.kingdom.save();
	}

	/** The health it meets this heir with: what they left it, or all of it. A hunt they walked out of is still to come. */
	function healthFor(g: Guardian): number {
		const { brain } = g;
		const { health } = brain.tuning;
		const wound = slice().wounds?.[g.guardianId];
		if (wound?.generation !== generation()) return health;
		if (isTroll(brain)) return wound.health;
		brain.hunted = wound.hunted;
		return Math.max(huntFloor(brain, health), wound.health);
	}

	function register(g: Guardian): void {
		if (g.body && !g.unregister) g.unregister = ctx.entities.damageables.add(g.body);
	}

	function unregister(g: Guardian): void {
		g.unregister?.();
		g.unregister = null;
	}

	function makeBody(g: Guardian): Damageable {
		const t = g.brain.tuning;
		const troll = isTroll(g.brain);
		/** Health before combat/'s cut, which clamps at 0, so the guard can put back what it turned. */
		let before = healthFor(g);
		/** What got through its guard on this hit. */
		let dealt = 0;
		const body: Damageable = {
			id: g.id,
			team: 'enemy',
			kind: 'enemy',
			subkind: g.brain.form,
			roomId: g.roomId,
			radius: t.radius,
			aim: () => {
				const at = isTroll(g.brain) ? landing(g.brain) : null;
				return at && { ...at, r: at.r * LANDING_OPENS };
			},
			// In the trees nothing lands on it, not even a bolt or a burn on its way there.
			evades: () => !isTroll(g.brain) && hidden(g.brain),
			windingUp: () => tellProgress(g.brain) !== null,
			// On guard at its post, or a friend, it is no fight.
			awake: () => fighting?.guardianId === g.guardianId,
			maxHealth: t.health,
			health: before,
			position: () => ({ x: g.brain.x, y: BODY_Y, z: g.brain.z }),
			onHit: (hit) => {
				const b = g.brain;
				// combat/ took the whole blow; outside an opening its guard turns all but a chip.
				if (b.state !== 'kneel') {
					const open = fighterOpened(b);
					dealt = guardFighter(b, hit.amount);
					if (dealt > 0) ctx.bus.emit('guardian:struck', { guardianId: g.guardianId, roomId: g.roomId, open });
					body.health = Math.max(isTroll(b) || !target() ? 0 : huntFloor(b, body.maxHealth), before - dealt);
				}
				judge(hit);
				before = body.health;
			},
			onDeath: () => {
				fallFighter(g.brain);
				unregister(g);
				removeSolid(g);
				ctx.bus.emit('fx:shake', { strength: 0.8, durationMs: 450 });
				ctx.bus.emit('fx:sound', { cue: troll ? 'troll-fall' : 'guardian-fall', position: body.position() });
				const before = structuredClone(memory(g.guardianId));
				resolve(g.guardianId, g.roomId, 'slain');
				startFall(g, before);
			},
		};
		/** What the hit means, once its damage is settled: hurt, kneel, or (kneeling) absorb or slay. */
		function judge(hit: HitInfo): void {
			const b = g.brain;
			const verdict = judgeHit({ kneeling: b.state === 'kneel', kneelTime: b.kneelTime }, body.health, body.maxHealth, hit.attackerId);
			if (verdict === 'absorb') {
				body.health = before;
				return;
			}
			if (verdict === 'slay') {
				body.health = 0;
				return;
			}
			markFought(g);
			if (dealt > 0) g.view.flash();
			if (verdict === 'hurt') {
				hitFighter(b, { direction: hit.direction, knockback: hit.knockback, amount: hit.amount, dealt, heavy: hit.knockback >= HEAVY_KNOCKBACK });
				const heir = target();
				if (!isTroll(b) && heir && arena && huntDue(b, body.health, body.maxHealth)) startHunt(b, heir, arena);
				return;
			}
			// Brought low: it kneels instead of falling, and nothing hurts it for the grace.
			body.health = Math.max(1, body.health);
			kneelFighter(b);
			unregister(g);
			ctx.bus.emit('fx:shake', { strength: 0.5, durationMs: 300 });
			ctx.bus.emit('fx:sound', { cue: troll ? 'troll-sit' : 'guardian-kneel', position: body.position() });
			ctx.bus.emit('guardian:yielded', { guardianId: g.guardianId, roomId: g.roomId, position: body.position(), facing: { x: b.fx, y: 0, z: b.fz } });
		}
		return body;
	}

	let offMotion = () => {};
	/** The hunt under way, and the state it was last dressed for. */
	let hunting: { guardianId: string; roomId: RoomId } | null = null;
	let huntState = '';

	function spawnGuardian(roomId: RoomId, spawn: Pick<SpawnDef, 'id' | 'x' | 'z' | 'arena'>): Guardian | null {
		const { id: guardianId, x, z } = spawn;
		const m = memory(guardianId);
		const done = resolvedNow(guardianId);
		// Slain this generation: the glade stays empty until the fawn takes it up.
		if (done === 'slain') return null;
		const form = formFor(m, guardianId);
		// Slain for good (the troll): nobody keeps this spot any more.
		if (!form) return null;
		const disposition: GuardianDisposition = done ? 'friendly' : dispositionFor(m);
		const brain = createFighter(form, x, z, rng.next() < 0.5 ? 1 : -1);
		const floor = spawn.arena ? { ...spawn.arena } : null;
		if (arena && floor) arena.bounds = floor;
		if (disposition === 'friendly') {
			const rest = restSpot(form, spawn, floor ?? undefined, brain.tuning.radius);
			befriendFighter(brain, rest);
			// Already resolved this generation: it is resting where it went.
			if (done) {
				brain.x = rest.x;
				brain.z = rest.z;
			}
		}
		const view = isTroll(brain) ? createTrollView(brain) : createGuardianView(brain.form);
		view.group.position.set(brain.x, 0, brain.z);
		ctx.scene.add(view.group);
		const g: Guardian = { id: `${roomId}:${guardianId}`, guardianId, roomId, disposition, metBy: generation(), brain, view, floor, heirOnFloor: false, body: null, unregister: null, unregisterTalk: null, px: brain.x, pz: brain.z, solid: addSolid(brain), entrance: disposition === 'friendly' ? null : entranceFor(form, m, generation(), prefersReducedMotion()), bed: null, fallenFor: -1, fall: null, landed: false };
		if (!isTroll(brain)) {
			// Here from the start, so its shader is built with the room. Where they may stand is settled as it falls.
			g.bed = createBloom({ ...BED, allows: () => true });
			ctx.scene.add(g.bed.group);
		}
		if (disposition !== 'friendly') {
			g.body = makeBody(g);
			register(g);
		}
		if (isTroll(brain)) g.unregisterTalk = addTalk(g);
		recordMeeting(m, generation());
		ctx.kingdom.save();
		ctx.bus.emit('guardian:encountered', { guardianId, roomId, disposition, generation: generation() });
		// A friendly guardian is not an enemy: nothing to count or draw a bar for.
		if (disposition !== 'friendly') ctx.bus.emit('enemy:spawned', { id: g.id, kind: form, roomId, position: { x, y: BODY_Y, z } });
		return g;
	}

	/**
	 * The troll talks (D16): interact while it guards or stands aside, and story/
	 * picks its line from what it remembers. The id follows story/'s witnesses
	 * (`<roomId>:npc:<id>`), so story/ can find where to show the line; its
	 * position is the troll's head. Never while it fights, sits or falls.
	 */
	function addTalk(g: Guardian): () => void {
		return ctx.entities.interactables.add({
			id: `${g.roomId}:npc:${g.guardianId}`,
			roomId: g.roomId,
			position: () => ({ x: g.brain.x, y: TALK.headY, z: g.brain.z }),
			radius: TALK.radius,
			prompt: 'prompt.talk',
			enabled: () => guardian === g && !gift && !heirDown && (g.brain.state === 'guard' || g.brain.state === 'friendly'),
			interact: () => talk(g),
		});
	}

	function talk(g: Guardian): void {
		ctx.bus.emit('npc:talked', { npcId: g.guardianId, roomId: g.roomId });
	}

	/** Whether the post takes coins now: its guardian is here, guarding, unpaid and unfriendly this generation. */
	function tollOpen(): boolean {
		const g = guardian;
		return !!toll && toll.pending === null && !heirDown && !!g && g.guardianId === toll.guardianId && g.brain.state === 'guard' && g.disposition !== 'friendly' && !resolvedNow(g.guardianId) && tollFor(normaliseMemory(ctx.kingdom.get().guardians[g.guardianId]), g.guardianId) > 0;
	}

	function placeToll(roomId: RoomId, prop: Pick<PropDef, 'id' | 'x' | 'z'>, guardianId: string): Toll {
		const t: Toll = { guardianId, roomId, coins: TOLLS[guardianId]!, x: prop.x, z: prop.z, pending: null, unregister: () => {} };
		t.unregister = ctx.entities.interactables.add({
			id: `${roomId}:toll:${prop.id}`,
			roomId,
			position: () => ({ x: prop.x, y: 0.8, z: prop.z }),
			radius: TALK.postRadius,
			prompt: 'prompt.pay-toll',
			labelled: true,
			enabled: tollOpen,
			interact: payToll,
		});
		return t;
	}

	/** Interact at the post: ask loot/ for the coins. Only interact pays (#34 F4); an attack near the post does nothing here. */
	function payToll(): void {
		if (!toll || !tollOpen()) return;
		const requestId = `toll:${toll.roomId}:${generation()}:${++tollRequests}`;
		// Set before the emit: loot/ may answer inside it.
		toll.pending = requestId;
		ctx.bus.emit('pouch:spend', { requestId, coins: toll.coins, reason: 'toll' });
	}

	/** loot/ took the coins: the troll steps aside, and this generation is resolved as `paid`. */
	function tollPaid(requestId: string): void {
		if (!toll || toll.pending !== requestId) return;
		toll.pending = null;
		const g = guardian;
		if (!g || g.guardianId !== toll.guardianId) return;
		ctx.bus.emit('fx:sound', { cue: 'toll-coins', position: { x: toll.x, y: 1, z: toll.z } });
		ctx.bus.emit('guardian:toll', { guardianId: g.guardianId, roomId: g.roomId, coins: toll.coins, generation: generation() });
		resolve(g.guardianId, g.roomId, 'paid');
		standAside(g);
		talk(g);
	}

	/** A short pouch: no coins move, and the troll says so. */
	function tollRefused(requestId: string): void {
		if (!toll || toll.pending !== requestId) return;
		toll.pending = null;
		if (guardian && guardian.guardianId === toll.guardianId) talk(guardian);
	}

	function removeToll(): void {
		toll?.unregister();
		toll = null;
	}

	/**
	 * Two generations of friendship (#278): the friendly troll hands the heir its
	 * gift once, when they come near. It turns to them and holds the iron out
	 * through a push-in (gift.ts), with its laugh. Its line comes with the iron.
	 */
	function giveGift(g: Guardian, itemId: string, heir: { x: number; z: number }): void {
		gift = { g, itemId, ms: 0, granted: false };
		const b = g.brain;
		const d = Math.hypot(heir.x - b.x, heir.z - b.z);
		if (d > 1e-3) {
			b.fx = (heir.x - b.x) / d;
			b.fz = (heir.z - b.z) / d;
		}
		// Frame the pair: the camera looks between them.
		ctx.bus.emit('cinematic:request', { id: GIFT_SHOT.id, focus: { x: (b.x + heir.x) / 2, y: 1.5, z: (b.z + heir.z) / 2 }, distance: GIFT_SHOT.distance, pushMs: GIFT_SHOT.pushMs, holdMs: GIFT_SHOT.holdMs, skipAfterMs: GIFT_SHOT.skipAfterMs });
		ctx.bus.emit('fx:sound', { cue: 'troll-laugh', position: { x: b.x, y: BODY_Y, z: b.z } });
	}

	/**
	 * The iron reaches the heir: magic/ records it. `gifted` is saved first, so a
	 * reload never gives it twice. With `say` the troll speaks as it lands: story/
	 * picks the gift's line only once `gifted` is true, so it can't talk sooner.
	 */
	function grantGift(say: boolean): void {
		if (!gift || gift.granted) return;
		gift.granted = true;
		memory(gift.g.guardianId).gifted = true;
		ctx.kingdom.save();
		ctx.bus.emit('item:granted', { itemId: gift.itemId, source: 'gift' });
		if (say) talk(gift.g);
	}

	/**
	 * The shot is over: on time, skipped, or cut short. A gift begun is always
	 * given. `say` is false when the heir has left the room: nobody is there to hear it.
	 */
	function endGift(say: boolean): void {
		grantGift(say);
		gift = null;
	}

	/** A friendly troll with its gift due, the heir close, and nothing resolved yet this generation (so not the heir who just passed). */
	function watchGift(g: Guardian, heir: { x: number; z: number } | null): void {
		if (gift || !heir || g.disposition !== 'friendly' || resolvedNow(g.guardianId)) return;
		const itemId = giftFor(normaliseMemory(ctx.kingdom.get().guardians[g.guardianId]), g.guardianId);
		if (itemId && Math.hypot(heir.x - g.brain.x, heir.z - g.brain.z) <= TALK.giftRange) giveGift(g, itemId, heir);
	}

	/** It comes on: one shot, with the fight held until it is over. */
	function startEntrance(g: Guardian): void {
		const plan = g.entrance;
		if (!plan) return;
		const scenery = createScenery(plan.form);
		scenery.group.position.set(g.brain.x, 0, g.brain.z);
		ctx.scene.add(scenery.group);
		entrance = { g, plan, ms: plan.from, struck: plan.kind === 'still', nameless: false, scenery };
		// Drawn at its first moment from the very first frame.
		dressEntrance(0);
		ctx.bus.emit('cinematic:request', entranceShot(plan, g.brain));
	}

	function dressEntrance(realDt: number): void {
		if (!entrance) return;
		const { g, plan, ms, nameless, scenery } = entrance;
		// A still picture is its last moment, with the mist hanging and the name up from the start.
		const still = plan.kind === 'still';
		const { pose, set } = entranceAt(plan.form, still ? ENTRANCE_BEATS[plan.form].end : ms);
		g.view.enter(pose);
		scenery?.animate(still ? 0 : realDt, still ? { ...set, mist: 1, part: 0.55, halo: 0.8 } : set);
		const { end } = ENTRANCE_BEATS[plan.form];
		title?.show(t(`guardian.${plan.form}`), nameless ? 0 : set.title, still ? 1 : Math.min(1, Math.max(0, 1 - (ms - end) / 350)));
	}

	function endEntrance(): void {
		if (!entrance) return;
		const { g, scenery } = entrance;
		entrance = null;
		g.view.enter(null);
		scenery?.group.removeFromParent();
		scenery?.dispose();
		title?.hide();
		// It has been seen standing already: the fight is not kept waiting again.
		if (g.brain.state === 'waiting') g.brain.timer = Math.min(g.brain.timer, 0.5);
	}

	/** One low shot of it going down (#637), with nothing on the screen but the fall. `memory` is from before it. */
	function startFall(g: Guardian, before: GuardianMemory): void {
		const b = g.brain;
		const f = { x: b.fx, z: b.fz };
		const heir = ctx.entities.player?.position ?? null;
		if (!arena) return;
		g.fall = planFall(b.form, b, f, heir, arena);
		g.view.leanTo(g.fall.side);
		if (heirDown || ctx.options.skipIntro) return;
		const kind = fallKind(b.form, before, prefersReducedMotion());
		bands = { id: FALL_ID, ms: 0, end: fallLasts(kind) };
		ctx.bus.emit('cinematic:request', fallShot(b.form, kind, b, g.fall, heir, ctx.camera.aspect));
	}

	/** The blow of it hitting the ground. */
	function landFall(g: Guardian): void {
		g.landed = true;
		const troll = isTroll(g.brain);
		const { x, z } = lyingAt(g.brain.form, g.brain, g.fall?.f ?? { x: g.brain.fx, z: g.brain.fz }, g.fall?.side);
		ctx.bus.emit('fx:shake', { strength: troll ? 0.7 : 0.35, durationMs: troll ? 420 : 280 });
		ctx.bus.emit('fx:puff', { position: { x, y: 0, z }, strength: troll ? 1 : 0.7 });
	}

	function dropBands(): void {
		if (!bands) return;
		bands = null;
		title?.hide();
	}

	/** Flowers spread from where a slain stag lies. */
	function growBed(g: Guardian, dt: number): void {
		if (g.brain.state === 'fallen') {
			if (g.fallenFor < 0 && g.bed) {
				const { form } = g.brain;
				const f = g.fall?.f ?? { x: g.brain.fx, z: g.brain.fz };
				const { x, z } = lyingAt(form, g.brain, f, g.fall?.side);
				g.bed.plant((dx, dz) => !!arena && !underBody(form, f, dx, dz) && !collide(arena, x + dx, z + dz, 0.2).blocked);
				g.bed.group.position.set(x, 0, z);
			}
			g.fallenFor = Math.max(0, g.fallenFor) + dt;
		}
		if (!g.bed) return;
		const { still } = MERCY_MOTION;
		// The first open as its head goes down.
		const reach = g.fallenFor < 0 ? 0 : still ? 99 : Math.max(0, g.fallenFor - fallBeats(g.brain.form).down + 0.7) * BED_SPEED;
		g.bed.animate(reach, still ? 0 : ctx.time.elapsed);
	}

	/** A cylinder the heir's walk stops at (their capsule collides with `Layer.enemy`); a dash still passes, as the dash drops that layer. */
	function addSolid(b: Fighter): RAPIER.Collider | null {
		if (!ctx.physics) return null;
		const { rapier, world } = ctx.physics;
		const h = SOLID_HEIGHT / 2;
		const desc = rapier.ColliderDesc.cylinder(h, b.tuning.radius).setTranslation(b.x, h, b.z).setCollisionGroups(groups(Layer.enemy, Layer.player));
		return world.createCollider(desc);
	}

	function removeSolid(g: Guardian): void {
		if (g.solid) ctx.physics.world.removeCollider(g.solid, false);
		g.solid = null;
	}

	/** Where the rings of its next blow show, and circles along the strip of a charge, for `entities.warnings`. */
	function warnings(): { x: number; z: number; r: number }[] {
		if (!guardian) return [];
		const { rings, lane } = guardian.view;
		const out = rings.filter((o) => o.visible).map((o) => {
			const at = o.getWorldPosition(new Vector3());
			return { x: at.x, z: at.z, r: o.getWorldScale(new Vector3()).x };
		});
		if (lane?.visible) {
			const { x: wide, z: long } = lane.getWorldScale(new Vector3());
			// Not while it is drawn at no size, to have its shader ready.
			const n = wide > 0.1 ? Math.ceil((long / wide) * 2) : 0;
			for (let i = 0; i <= n && n; i++) {
				const at = lane.localToWorld(new Vector3(0, 0, i / n));
				out.push({ x: at.x, z: at.z, r: wide / 2 });
			}
		}
		return out;
	}

	function removeGuardian(): void {
		if (!guardian) return;
		guardian.unregisterTalk?.();
		guardian.unregisterTalk = null;
		unregister(guardian);
		removeSolid(guardian);
		// Slain or not, its body belongs to this room: the next is built round the same origin (#635).
		guardian.view.group.removeFromParent();
		guardian.view.dispose();
		guardian.bed?.group.removeFromParent();
		guardian.bed?.dispose();
		guardian = null;
		tellFight(null);
	}

	/**
	 * How the seal's keeper stands for this heir: this generation's ending with
	 * it, or `passed` once it is gone for good (the troll), so a slayer who died
	 * before the seal never leaves it shut for every later heir. Not `slain`: the
	 * seal record names this heir, who never met it. A keeper still there (the
	 * stag or its fawn, a spared or paid troll) needs facing, passing or paying
	 * again by each heir. Null while it still bars the seal.
	 */
	function keeperOutcome(sealId: string): GuardianOutcome | null {
		const keeper = SEAL_KEEPERS[sealId];
		if (!keeper) return 'passed';
		const now = resolvedNow(keeper);
		if (now) return now;
		const m = normaliseMemory(ctx.kingdom.get().guardians[keeper]);
		return formFor(m, keeper) === null ? 'passed' : null;
	}

	function sealReady(sealId: string): boolean {
		return keeperOutcome(sealId) !== null;
	}

	function sealBroken(sealId: string): boolean {
		return ctx.kingdom.get().seals[sealId]?.broken === true;
	}

	function breakSeal(s: Seal): void {
		if (sealBroken(s.sealId) || !sealReady(s.sealId)) return;
		const outcome = keeperOutcome(s.sealId)!;
		const { heir } = ctx.kingdom.get();
		ctx.kingdom.update((k) => {
			k.seals[s.sealId] = { broken: true, generation: generation(), heirName: heir.name, outcome };
		});
		ctx.kingdom.save();
		ctx.bus.emit('seal:broken', { sealId: s.sealId, roomId: s.roomId, generation: generation(), heirName: heir.name, outcome });
		startShow(s);
	}

	/**
	 * A seal its keeper still bars answers the heir (#436): a line over the stone that says who
	 * keeps it and what to do, and the barred door's dull knock. Once per `SEAL_ANSWER.repeat`.
	 */
	function answerBarred(s: Seal): void {
		if (sealBroken(s.sealId) || sealReady(s.sealId) || ctx.time.elapsed - s.answeredAt < SEAL_ANSWER.repeat) return;
		s.answeredAt = ctx.time.elapsed;
		const keeper = SEAL_KEEPERS[s.sealId];
		const friendly = !!keeper && dispositionFor(normaliseMemory(ctx.kingdom.get().guardians[keeper])) === 'friendly';
		ctx.bus.emit('fx:sound', { cue: 'blocked', position: { x: s.x, y: 1, z: s.z } });
		ctx.bus.emit('bark:show', { id: 'seal-barred', text: t(barredSealLine(keeper, friendly)), speaker: null, position: { x: s.x, y: 2.4, z: s.z }, durationMs: SEAL_ANSWER.durationMs, channel: 'bark' });
	}

	/** Push the camera in on the seal and stage the break, then name what the family changed. */
	function startShow(s: Seal): void {
		endShow();
		s.breakMs = 0;
		const lines = changedRooms(ctx.kingdom.get().history).flatMap((room) => {
			const def = rooms[room.roomId];
			const to = def?.states[room.to];
			return def && to ? [{ room, text: t('seal.changed', { room: t(def.name), state: to.label, heir: room.heirName }) }] : [];
		});
		const heir = ctx.entities.player?.position;
		bands = { id: SEAL_SHOT.id, ms: 0, end: SEAL_SHOT.pushMs + SEAL_SHOT.holdMs };
		foot = 0;
		show = { ms: 0, lines, fired: new Set(), from: heir && Math.hypot(heir.x - s.x, heir.z - s.z) < SEAL_STAND.clear ? { x: heir.x, z: heir.z } : null };
		ctx.bus.emit('cinematic:request', { id: SEAL_SHOT.id, focus: { x: s.x, y: SEAL_SHOT.focusY, z: s.z }, distance: SEAL_SHOT.distance, pushMs: SEAL_SHOT.pushMs, holdMs: SEAL_SHOT.holdMs, skipAfterMs: SEAL_SHOT.skipAfterMs });
	}

	/** Once per beat, as the show reaches it. */
	function beat(name: string, at: number, fn: () => void): void {
		if (show && show.ms >= at && !show.fired.has(name)) {
			show.fired.add(name);
			fn();
		}
	}

	/**
	 * Clear the stage: at the end, on a skip, or leaving the room. The seal stays broken.
	 * `played` (the end or a skip) adds the beat after it: a caption that says where to go next.
	 */
	function endShow(played = false): void {
		if (!show) return;
		show = null;
		dropBands();
		if (seal && seal.breakMs !== null) seal.breakMs = SPENT;
		if (caption) caption.hidden = true;
		if (!played) return;
		if (seal) seal.afterMs = 0;
		const next = sealCaption(seal?.sealId ?? '', RIVER_OPEN);
		if (next) ctx.bus.emit('bark:show', { id: 'seal-after', text: t(next), speaker: null, position: null, durationMs: WAY.afterMs, channel: 'bark' });
	}

	function placeSeal(roomId: RoomId, prop: Pick<PropDef, 'id' | 'x' | 'z'>, gate?: SealGate): Seal {
		const stone = ctx.scene.getObjectByName(`seal-stone:${prop.id}`);
		const mesh = stone?.getObjectByName('kit:seal-stone:mesh');
		const view = createSealView(gate, {
			stone: mesh instanceof Mesh ? mesh : null,
			rune: stone?.getObjectByName('glow') ?? null,
			allows: (x, z) => !!arena && !collide(arena, prop.x + x, prop.z + z, 0.2).blocked,
		});
		view.group.position.set(prop.x, 0, prop.z);
		ctx.scene.add(view.group);
		const s: Seal = {
			sealId: prop.id,
			roomId,
			view,
			x: prop.x,
			z: prop.z,
			breakMs: sealBroken(prop.id) ? SPENT : null,
			afterMs: null,
			answeredAt: -Infinity,
			unregister: () => {},
		};
		const at = { roomId, position: () => ({ x: prop.x, y: 0.8, z: prop.z }), radius: 2 };
		const unregisterBreak = ctx.entities.interactables.add({
			...at,
			id: `seal:${prop.id}`,
			prompt: 'prompt.break-seal',
			enabled: () => !sealBroken(prop.id) && sealReady(prop.id),
			interact: () => breakSeal(s),
		});
		// Its keeper still bars it: the stone takes the press and says why, under its own prompt.
		const unregisterBarred = ctx.entities.interactables.add({
			...at,
			id: `seal:${prop.id}:barred`,
			prompt: 'prompt.try-seal',
			enabled: () => !sealBroken(prop.id) && !sealReady(prop.id),
			interact: () => answerBarred(s),
		});
		s.unregister = () => {
			unregisterBreak();
			unregisterBarred();
		};
		return s;
	}

	/** The gate or door beyond a seal, relative to the seal: the face it turns to the room. */
	function gateOf(prop: Pick<PropDef, 'id' | 'x' | 'z'>, room: RoomDef, blocks: readonly BlockDef[]): SealGate | undefined {
		const next = SEAL_NEXT[prop.id];
		const b = next?.gate ? blocks.find((x) => x.id === next.gate) : undefined;
		if (b) return { dx: b.x - prop.x, dz: b.z + b.d / 2 - prop.z, w: b.w, h: b.h ?? 3 };
		const door = next?.door && RIVER_OPEN ? room.doors.find((d) => d.id === next.door) : undefined;
		if (!door) return undefined;
		// A little into the room, or its light would cut into the door's own frame.
		const width = room.size.width - 0.7;
		const depth = room.size.depth - 0.7;
		const at = { north: [door.offset, -depth / 2, 0], south: [door.offset, depth / 2, Math.PI], west: [-width / 2, door.offset, Math.PI / 2], east: [width / 2, door.offset, -Math.PI / 2] }[door.side] as [number, number, number];
		const dx = at[0] - prop.x;
		const dz = at[1] - prop.z;
		return { dx, dz, w: door.width ?? 2, h: 2.4, open: { facing: at[2] - Math.atan2(dx, dz) } };
	}

	/** The light towards the gate: running during the show, lit while the caption after it is up. */
	const sealWay = (s: Seal) => wayAt(show ? show.ms : null, s.afterMs);

	function removeSeal(): void {
		if (!seal) return;
		seal.unregister();
		seal.view.group.removeFromParent();
		seal.view.dispose();
		seal = null;
	}

	/**
	 * Bar the deck to a heir who arrived off it with a move held, while the troll guards.
	 * Thin walls just inside each edge, solid to the heir only, until `watchHold` lifts them.
	 * Only for an arrival within `DECK_BAR.reach` of the troll: the hold leaves the heir where they
	 * can talk or pay, and at the deck's far end they can do neither, so there it would only trap them (#436).
	 */
	function holdAtDeck(g: Guardian, at: { x: number; z: number }): void {
		if (!g.floor || g.brain.state !== 'guard' || inRect(g.floor, at.x, at.z)) return;
		if (Math.hypot(at.x - g.brain.x, at.z - g.brain.z) > DECK_BAR.reach) return;
		const move = ctx.input?.move();
		if (!move || (move.x === 0 && move.y === 0)) return;
		hold = { move: { ...move }, bars: [], ends: null };
		if (!ctx.physics) return;
		const { rapier, world } = ctx.physics;
		const { x, z, w, d } = g.floor;
		const { inset, thickness: t, height: h } = DECK_BAR;
		const bar = (cx: number, cz: number, bw: number, bd: number): void => {
			const desc = rapier.ColliderDesc.cuboid(bw / 2, h / 2, bd / 2).setTranslation(cx, h / 2, cz).setCollisionGroups(groups(Layer.static, Layer.player));
			hold!.bars.push(world.createCollider(desc));
		};
		bar(x, z + d / 2 - inset, w, t);
		bar(x, z - d / 2 + inset, w, t);
		bar(x + w / 2 - inset, z, t, d);
		bar(x - w / 2 + inset, z, t, d);
	}

	function releaseHold(): void {
		if (!hold) return;
		for (const c of hold.bars) ctx.physics.world.removeCollider(c, false);
		hold = null;
	}

	/** The hold ends a moment after the arrival move is let go or turned, or at once if the troll stops guarding (struck, paid). */
	function watchHold(dt: number): void {
		if (!hold) return;
		const move = ctx.input.move();
		if (hold.ends === null && move.x * hold.move.x + move.y * hold.move.y <= 0) hold.ends = DECK_BAR.linger;
		else if (hold.ends !== null) hold.ends -= dt;
		if (guardian?.brain.state !== 'guard' || (hold.ends !== null && hold.ends <= 0)) releaseHold();
	}

	function clear(): void {
		tellHunt(null);
		endEntrance();
		dropBands();
		releaseHold();
		endShow();
		endGift(false);
		removeToll();
		removeGuardian();
		removeSeal();
		surge?.dispose();
		surge = null;
	}

	/** Have the waves in while the heir is still on the bank: their code is a chunk of its own, and their shaders are built as they are first drawn. */
	function prepareSurge(g: Guardian): void {
		surgeTurn = newSurgeTurn();
		const river = besideBridge(rooms[g.roomId]?.states.base?.blocks ?? []);
		if (!isTroll(g.brain) || g.disposition === 'friendly' || river.length < 2) return;
		void Promise.all([import('@art/kit/river/ebb/index'), import('@art/kit/river/bridge')]).then(
			([art, { BRIDGE_WATER_DEPTH }]) => {
				if (guardian !== g || surge) return;
				surge = createSurge(art, rng.fork('surge'), river, -BRIDGE_WATER_DEPTH);
				surge.setLevel(level);
				ctx.scene.add(surge.group);
			},
			// Offline or a failed chunk: the club sticks without them.
			() => {},
		);
	}

	function target(): { x: number; z: number; r: number } | null {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		if (!player || !player.controllable || (body && body.health <= 0)) return null;
		return { x: player.position.x, z: player.position.z, r: body?.radius ?? 0.45 };
	}

	/**
	 * The troll's deck: stepping onto it starts the fight (unless `hold` bars it), and stepping off it
	 * while the troll sits spares it (dying there does not). Only a step off
	 * counts, so a heir who brought it low from the bank must walk on and off.
	 */
	function watchFloor(g: Guardian, heir: { x: number; z: number } | null): void {
		if (!g.floor || !heir) return;
		const on = inRect(g.floor, heir.x, heir.z);
		// A held heir can't reach the deck; should one get there anyway, the door's step still doesn't count.
		if (on && g.brain.state === 'guard' && !hold) provokeFighter(g.brain);
		if (!on && g.heirOnFloor && g.brain.state === 'kneel' && !heirDown) spareInPlace(g);
		g.heirOnFloor = on;
	}

	/**
	 * Spared without leaving the room: it gets up and steps aside, and can no
	 * longer be slain. It says so at once (#34 F9): a laugh and a line, beside
	 * hud/'s outcome on `guardian:resolved`.
	 */
	function spareInPlace(g: Guardian): void {
		resolve(g.guardianId, g.roomId, 'spared');
		standAside(g);
		ctx.bus.emit('fx:sound', { cue: 'troll-laugh', position: { x: g.brain.x, y: BODY_Y, z: g.brain.z } });
		talk(g);
	}

	/** Spared or paid: no longer a foe this visit. It walks to its resting spot and lets the heir by. */
	function standAside(g: Guardian): void {
		unregister(g);
		g.body = null;
		g.disposition = 'friendly';
		befriendFighter(g.brain, restSpot(g.brain.form, g.brain.rest, g.floor ?? undefined, g.brain.tuning.radius));
	}

	/** Turn one brain action into events. */
	/** The stag goes into the trees and the light goes with it; or it is done there, slain heirs and left rooms too. */
	function tellHunt(g: Guardian | null): void {
		const b = g && !isTroll(g.brain) ? g.brain : null;
		// The light is on its way back by the last opening, and at once over a fallen heir.
		const on = !!b?.hunt && !heirDown && !(b.state === 'skid' && b.hunt.charge >= b.tuning.hunt!.tells.length);
		if (on === !!hunting) return;
		const about = on ? { guardianId: g!.guardianId, roomId: g!.roomId } : hunting!;
		hunting = on ? about : null;
		dimAir(on ? 1 : 0, 0.9);
		ctx.bus.emit('guardian:hunting', { ...about, on });
	}

	/** The hedge and the marks of its charges out of the trees. */
	function dressHunt(g: Guardian, dt: number): void {
		const b = g.brain;
		if (isTroll(b)) return;
		const h = b.hunt;
		// It shows as it lands in the trees and again as it warns.
		if (b.state !== huntState) {
			huntState = b.state;
			const shakes = b.state === 'lurk' ? 500 : b.state === 'lurk-tell' ? b.tellTotal * 1000 : 0;
			if (shakes) ctx.bus.emit('trees:shake', { roomId: g.roomId, x: b.x, z: b.z, durationMs: shakes });
			if (b.state === 'skid' || !h) waveGrass(b, 0, 0);
		}
		const tell = b.state === 'lurk-tell' ? tellProgress(b) : null;
		if (tell !== null) waveGrass(h!.at, 2.6, 0.5 + 0.5 * tell);
		g.view.hunt?.(h && { dt, tell, fixed: fixed(b), reach: h.reach, hidden: hidden(b), lift: b.state === 'bound' ? Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - b.timer / h.leap))) * 1.7 : 0, safe: ctx.settings.get().colourSafe });
	}

	function act(g: Guardian, action: FighterAction): void {
		const b = g.brain;
		const here = { x: b.x, y: BODY_Y, z: b.z };
		switch (action.type) {
			case 'telegraph':
				ctx.bus.emit('enemy:telegraph', { id: g.id, position: here, durationMs: action.durationMs });
				// Cue ids stay literal here: audio/'s catalogue test reads them from the emit.
				ctx.bus.emit('fx:sound', {
					cue: action.attack === 'charge' ? 'guardian-paw' : action.attack === 'slam' ? 'troll-heave' : action.attack === 'lob' ? 'troll-grunt' : isTroll(b) ? 'troll-snort' : 'guardian-snort',
					position: here,
				});
				break;
			case 'attack': {
				// The stag's numbers live in its tuning; the troll's actions carry their own.
				const own = 'damage' in action ? action : null;
				const stag = isTroll(b) ? null : b.tuning;
				ctx.bus.emit('enemy:attack', {
					id: g.id,
					origin: { x: action.origin.x, y: BODY_Y, z: action.origin.z },
					direction: { x: action.direction.x, y: 0, z: action.direction.z },
					radius: action.radius,
					damage: own ? own.damage : action.attack === 'sweep' ? stag!.sweep.damage : stag!.damage,
					knockback: own ? own.knockback : stag!.knockback,
				});
				break;
			}
			case 'crash': {
				const at = { x: action.x, y: BODY_Y, z: action.z };
				ctx.bus.emit('fx:impact', { position: at, strength: 1, kind: 'land' });
				ctx.bus.emit('fx:shake', { strength: 0.6, durationMs: 350 });
				ctx.bus.emit('fx:rumble', { strong: 0.7, weak: 0.4, durationMs: 300 });
				ctx.bus.emit('fx:sound', { cue: 'guardian-crash', position: at });
				break;
			}
			case 'slam': {
				const at = { x: action.x, y: 0.1, z: action.z };
				ctx.bus.emit('fx:impact', { position: at, strength: 1, kind: 'land' });
				ctx.bus.emit('fx:shake', { strength: 0.7, durationMs: 380 });
				ctx.bus.emit('fx:rumble', { strong: 0.8, weak: 0.5, durationMs: 320 });
				ctx.bus.emit('fx:sound', { cue: 'troll-slam', position: at });
				// A weak plank under the club gives way: world/ turns it into a gap and answers with block:broken.
				if (arena && isTroll(b)) {
					for (const blockId of planksNear(arena, action.x, action.z, b.tuning.slam.plankRadius)) {
						ctx.bus.emit('block:break', { roomId: g.roomId, blockId, cause: 'troll-slam' });
						ctx.bus.emit('fx:sound', { cue: 'plank-break', position: at });
					}
				}
				break;
			}
			case 'stuck':
				surge?.start(g.brain.z, !MERCY_MOTION.still && greatSurge(surgeTurn, (g.body?.health ?? 0) / (g.body?.maxHealth ?? 1)), MERCY_MOTION.still);
				ctx.bus.emit('fx:sound', { cue: 'troll-stuck', position: { x: action.x, y: 0.5, z: action.z } });
				break;
			case 'throw':
				break;
			case 'land': {
				const at = { x: action.x, y: 0.1, z: action.z };
				ctx.bus.emit('fx:impact', { position: at, strength: 0.8, kind: 'land' });
				ctx.bus.emit('fx:shake', { strength: 0.4, durationMs: 250 });
				break;
			}
		}
	}

	return {
		id: 'guardian',
		init(c) {
			const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
			const settle = () => (MERCY_MOTION.still = still?.matches ?? false);
			settle();
			still?.addEventListener('change', settle);
			offMotion = () => still?.removeEventListener('change', settle);
			ctx = c;
			ctx.entities.warnings = warnings;
			rng = c.rng.fork('guardian');
			registerStrings({
				'prompt.break-seal': 'Break the seal',
				'prompt.try-seal': 'Try the seal',
				// A seal its keeper still bars (#436), by keeper: SEAL_BARRED in tuning.ts.
				'seal.barred': 'The seal holds. Its keeper still guards it.',
				'seal.barred.old-stag': 'The seal holds. Its keeper in the glade still guards it. Spare it or fell it.',
				'seal.barred.old-stag.friendly': 'The seal holds. Its keeper in the glade still guards it. Go to it, and it will let you by.',
				'seal.barred.troll': 'The seal holds. The troll on the bridge still keeps it. Pay it, spare it or fell it.',
				'seal.barred.troll.friendly': 'The seal holds. The troll on the bridge still keeps it. Go to it, and it will let you by.',
				// Says the troll's toll, TOLLS.troll (the test keeps them in step).
				'prompt.pay-toll': 'Pay 30',
				// Display names by form (the damageable's subkind), for hud/'s guardian bar.
				'guardian.old-stag': 'The Old Stag',
				'guardian.fawn': 'The Fawn',
				'guardian.troll': 'Old Tollan',
				'seal.changed': '{room}: {state}, since {heir}',
				'seal.after': 'The seal is broken. Go home and tell the family.',
				'seal.after.forest': 'The seal is broken. The west door stands open to the river. The lit waystone leads home.',
			});
			if (typeof document !== 'undefined') {
				caption = document.createElement('div');
				caption.className = 'guardian-caption';
				caption.hidden = true;
				Object.assign(caption.style, {
					position: 'absolute',
					left: '50%',
					// In the middle of the dark band (title.css), or clear of the home indicator (#429).
					bottom: 'max(var(--safe-bottom, 0px), calc(4.5vh - 1em))',
					transform: 'translateX(-50%)',
					padding: '0.35em 0',
					color: '#fff1c9',
					font: '600 18px/1.3 var(--ui-text, system-ui, sans-serif)',
					pointerEvents: 'none',
					// Its own width, or half the screen is all it gets.
					width: 'max-content',
					maxWidth: '90vw',
					textAlign: 'center',
					textWrap: 'balance',
					boxSizing: 'border-box',
				});
				c.overlay.appendChild(caption);
				title = createTitle(c.overlay);
			}
			// The camera ended the shot: on time, or skipped. Either way the stage clears.
			c.bus.on('cinematic:skipped', ({ id }) => {
				if (bands?.id === id) bands.ms = Math.max(bands.ms, bands.end);
				if (id !== ENTRANCE_ID || !entrance) return;
				const { title: named, end } = ENTRANCE_BEATS[entrance.plan.form];
				// Skipped before its name came up: it doesn't flash up on the way out.
				entrance.nameless = entrance.plan.kind !== 'still' && entrance.ms < named;
				entrance.ms = Math.max(entrance.ms, end);
				entrance.struck = true;
			});
			c.bus.on('cinematic:ended', ({ id }) => {
				if (id === ENTRANCE_ID) endEntrance();
				if (id === FALL_ID && bands?.id === FALL_ID) dropBands();
				if (id === SEAL_SHOT.id) endShow(true);
				if (id === GIFT_SHOT.id) endGift(true);
			});
			c.bus.on('pouch:spent', ({ requestId }) => tollPaid(requestId));
			c.bus.on('pouch:refused', ({ requestId }) => tollRefused(requestId));

			c.bus.on('room:entered', ({ roomId, stateId, spawn, fromRoomId }) => {
				clear();
				const room = rooms[roomId];
				const state = room?.states[stateId] ?? room?.states.base;
				const gone = new Set([...(c.kingdom.get().rooms[roomId]?.cleared ?? []), ...[...smashed].filter((k) => k.startsWith(`${roomId}:`)).map((k) => k.slice(roomId.length + 1))]);
				arena = room ? buildArena(room, state, gone) : null;
				for (const s of state?.spawns ?? []) {
					if (s.kind === 'guardian' && !guardian) guardian = spawnGuardian(roomId, s);
				}
				if (guardian) holdAtDeck(guardian, spawn);
				if (guardian) prepareSurge(guardian);
				for (const p of state?.props ?? []) {
					if (p.kind === 'seal-stone' && !seal) seal = placeSeal(roomId, p, gateOf(p, room, state?.blocks ?? []));
					// The post belongs to the guardian here, if it charges one; no guardian (slain), no toll.
					if (p.kind === 'toll-post' && !toll && guardian && TOLLS[guardian.guardianId]) toll = placeToll(roomId, p, guardian.guardianId);
				}
				// Walked past a friendly guardian to the seal it keeps: it let the heir pass.
				// Only for a heir who walks in, not one a reload puts back here.
				if (guardian && fromRoomId !== null && !c.options.skipIntro) startEntrance(guardian);
				const left = leftFriendly;
				leftFriendly = null;
				if (left && seal && SEAL_KEEPERS[seal.sealId] === left.guardianId) resolve(left.guardianId, left.roomId, 'passed');
			});

			// Walking out of the glade while it kneels spares it. Dying there does not.
			c.bus.on('room:exited', () => {
				const g = guardian;
				if (g && !heirDown) {
					if (g.brain.state === 'kneel') resolve(g.guardianId, g.roomId, 'spared');
					else if (g.disposition === 'friendly') leftFriendly = { guardianId: g.guardianId, roomId: g.roomId };
					else keepWounds(g);
				}
				clear();
			});

			// A new kingdom mid-gift: the gift belonged to the old one, so it is dropped, never granted into the new.
			c.bus.on('kingdom:reset', () => (gift = null));
			c.bus.on('player:died', () => (heirDown = true));
			// Kept for a wave made later: most machines have settled on a step long before the bridge.
			c.bus.on('quality:changed', (q) => {
				level = q.level;
				surge?.setLevel(level);
			});
			c.bus.on('run:started', () => {
				// The troll's body is in the river kit's chunk: have it in before a heir reaches the bridge.
				prepareGuardianModels();
				void loadTrollKit();
				if (!queued) c.shaders?.add(...guardianFirsts());
				queued = true;
				heirDown = false;
				smashed.clear();
			});
			c.bus.on('breakable:smashed', ({ id, roomId }) => {
				smashed.add(id);
				if (arena && roomId === c.entities.currentRoomId) clearProp(arena, id.slice(roomId.length + 1));
			});
			// A plank the troll's slam broke is a gap now: it won't walk into it.
			c.bus.on('block:broken', ({ roomId, blockId }) => {
				if (arena && roomId === c.entities.currentRoomId) breakPlank(arena, blockId);
			});
			// The current attack landed: stop asking combat/ for it.
			c.bus.on('combat:hit', ({ attackerId }) => {
				if (guardian && attackerId === guardian.id) guardian.brain.landed = true;
			});

			c.debug.expose('guardian', () => {
				const g = guardian;
				if (!g) return null;
				return {
					id: g.id,
					guardianId: g.guardianId,
					form: g.brain.form,
					disposition: g.disposition,
					state: g.brain.state,
					health: g.body?.health ?? null,
					maxHealth: g.body?.maxHealth ?? null,
					kneelTime: g.brain.kneelTime,
					hittable: g.unregister !== null,
					hunt: isTroll(g.brain) || !g.brain.hunt ? null : { charge: g.brain.hunt.charge, at: g.brain.hunt.at, fixed: fixed(g.brain) },
					entrance: entrance ? { kind: entrance.plan.kind, ms: Math.round(entrance.ms) } : null,
					x: g.brain.x,
					z: g.brain.z,
					...(isTroll(g.brain)
						? { held: hold !== null, kitBody: (g.view as TrollView).kitBody(), ring: { x: g.brain.ringX, z: g.brain.ringZ }, boulder: g.brain.boulder ? { x: g.brain.boulder.x, z: g.brain.boulder.z } : null, slams: g.brain.slams, stuckClubs: g.brain.stuckClubs, floor: g.floor }
						: {}),
				};
			});
			c.debug.action('hurtGuardian', ((amount = 1) => {
				guardian?.body?.onHit?.({ amount, direction: { x: 0, y: 0, z: -1 }, knockback: 0, attackerId: 'player' } as never);
				return guardian?.body?.health ?? null;
			}) as never);
			c.debug.expose('surge', () => surge?.stats() ?? null);
			c.debug.expose('toll', () => (toll ? { guardianId: toll.guardianId, coins: toll.coins, open: tollOpen(), pending: toll.pending, gifting: gift !== null } : null));
			c.debug.expose('seal', () => (seal ? { sealId: seal.sealId, ready: sealReady(seal.sealId), broken: sealBroken(seal.sealId), way: sealWay(seal) } : null));
			c.debug.expose('sealShow', () => (show ? { ms: show.ms, rooms: show.lines.map((x) => x.room.roomId) } : null));
			// Dev arena: put a guardian or a seal in the current room when its data has none.
			c.debug.action('spawnGuardian', ((guardianId = 'old-stag', x = 0, z = 0) => {
				const room = c.entities.currentRoomId;
				if (!room) throw new Error('spawnGuardian: no room');
				if (!guardian) {
					arena ??= buildArena(rooms[room] ?? { size: { width: 30, depth: 26 } }, undefined);
					// The troll needs a deck: use the room's own if its data has a troll spawn, else a stand-in.
					const deck = Object.values(rooms[room]?.states ?? {}).flatMap((st) => st.spawns).find((sp) => sp.id === guardianId)?.arena;
					guardian = spawnGuardian(room, { id: guardianId, x, z, arena: guardianId === 'troll' ? (deck ?? { ...DEV_DECK }) : undefined });
				}
				return guardian?.id ?? null;
			}) as never);
			c.debug.action('placeSeal', ((sealId = 'seal-stone', x = 0, z = -2) => {
				const room = c.entities.currentRoomId;
				if (!room) throw new Error('placeSeal: no room');
				seal ??= placeSeal(room, { id: sealId, x, z });
				return seal.sealId;
			}) as never);
		},
		update(dt) {
			if (show) {
				show.ms += dt * 1000;
				if (seal && seal.breakMs !== null && seal.breakMs < SPENT) seal.breakMs = show.ms;
				if (show.from && seal) {
					ctx.entities.player?.teleport({ ...backOff(show.from, seal, show.ms), y: 0 });
					if (show.ms >= SEAL_STAND.ms) show.from = null;
				}
				beat('crack', BEATS.crack, () => {
					// The river seal cracks with the river rushing in (#283).
					ctx.bus.emit('fx:sound', { cue: seal?.sealId === 'river-seal' ? 'river-seal-crack' : 'seal-crack' });
					ctx.bus.emit('fx:shake', { strength: 0.25, durationMs: 700 });
				});
				beat('light', BEATS.light, () => {
					ctx.bus.emit('fx:sound', { cue: 'seal-break' });
					ctx.bus.emit('fx:shake', { strength: 0.7, durationMs: 600 });
					ctx.bus.emit('fx:rumble', { strong: 0.8, weak: 0.5, durationMs: 500 });
				});
				beat('land', STONE_LANDS_MS, () => {
					ctx.bus.emit('fx:shake', { strength: 0.25, durationMs: 220 });
					if (seal) ctx.bus.emit('fx:puff', { position: { x: seal.x, y: 0, z: seal.z + 0.6 }, strength: 0.7 });
				});
				// Without camera/ (or if it never ends the shot), the stage still clears on time.
				if (show.ms >= BEATS.end + 500) endShow(true);
			}
			if (seal && seal.afterMs !== null) seal.afterMs += dt * 1000;
			if (entrance) {
				const { plan } = entrance;
				const beats = ENTRANCE_BEATS[plan.form];
				entrance.ms += dt * 1000;
				if (!entrance.struck && entrance.ms >= beats.strike) {
					entrance.struck = true;
					const big = plan.form === 'troll';
					ctx.bus.emit('fx:shake', { strength: big ? 0.7 : 0.3, durationMs: big ? 420 : 260 });
					ctx.bus.emit('fx:rumble', { strong: big ? 0.8 : 0.4, weak: 0.4, durationMs: 260 });
					if (big) ctx.bus.emit('fx:puff', { position: { x: entrance.g.brain.x, y: 0, z: entrance.g.brain.z + 0.6 }, strength: 1 });
				}
				// Without camera/ (or if it never ends the shot), the fight still starts.
				if (entrance.ms >= beats.end + 2000) endEntrance();
			}
			if (gift) {
				gift.ms += dt * 1000;
				if (gift.ms >= GIFT_BEATS.land) grantGift(true);
				// Without camera/ (or if it never ends the shot), it still ends on time.
				if (gift.ms >= GIFT_BEATS.end + 500) endGift(true);
			}
			if (bands) {
				bands.ms += dt * 1000;
				// Without camera/ (or if it never ends the shot), the screen is given back.
				if (bands.ms >= bands.end + 2000) dropBands();
			}
			watchHold(dt);
			const g = guardian;
			if (!g || !arena) return;
			const b = g.brain;
			if (!g.landed && !MERCY_MOTION.still && g.fallenFor >= fallBeats(b.form).land) landFall(g);
			const heir = target();
			watchFloor(g, heir);
			tellFight(g);
			tellHunt(g);
			watchGift(g, heir);
			if (b.state === 'kneel' && b.kneelTime >= KNEEL_GRACE) register(g);
			// Handing its gift over, it stands where it is, turned to the heir.
			if (gift?.g !== g && !entrance) for (const action of stepFighter(b, dt, b.state === 'kneel' || b.state === 'fallen' ? null : heir, arena, () => {
				if (typeof document === 'undefined') return true;
				const clear = clearNow(ctx.camera, ctx.overlay);
				return SHOWS.every((s) => clear(b.x + b.fx * s.ahead, s.y, b.z + b.fz * s.ahead, s.room));
			})) act(g, action);
			keepOffHeir(b, heir, arena, dt);
			g.solid?.setTranslation({ x: b.x, y: SOLID_HEIGHT / 2, z: b.z });
		},
		frame(_alpha, realDt) {
			const g = guardian;
			if (g) {
				const b = g.brain;
				// It goes down with the shot of it: slower in a slowed game, and not at all behind the menu.
				const bodyDt = b.state === 'fallen' ? realDt * ctx.time.speed : realDt;
				const speed = realDt > 0 ? Math.hypot(b.x - g.px, b.z - g.pz) / realDt : 0;
				g.px = b.x;
				g.pz = b.z;
				g.view.group.position.set(b.x, 0, b.z);
				g.view.group.rotation.y = g.fall ? turnAt(b.form, { x: b.fx, z: b.fz }, g.fall.f, MERCY_MOTION.still ? 60 : Math.max(0, g.fallenFor) + bodyDt) : Math.atan2(b.fx, b.fz);
				if (isTroll(b)) {
					const heir = ctx.entities.player?.position;
					(g.view as TrollView).offer(gift?.g === g && heir ? { ...giftAt(gift.ms), to: { x: heir.x, y: GIFT_HANDS_Y, z: heir.z } } : null);
				}
				dressEntrance(realDt);
				dressHunt(g, realDt * ctx.time.speed);
				g.view.animate(bodyDt, b.state, tellProgress(b), speed);
				growBed(g, bodyDt);
				// Whatever ends the opening ends the waves: his yield above all.
				if (surge) {
					if (b.state !== 'stuck') surge.stop();
					surge.frame(realDt * ctx.time.speed);
				}
			}
			if (bands) title?.show('', 0, Math.min(1, bands.ms / 250, Math.max(0, 1 - (bands.ms - bands.end) / 350)), show ? foot : 0);
			if (seal) seal.view.animate(realDt, sealReady(seal.sealId), seal.breakMs, sealWay(seal), MERCY_MOTION.still);
			if (show && caption) {
				const now = lineAt(show.ms, show.lines.length);
				caption.hidden = !now;
				if (now) {
					const { text } = show.lines[now.index]!;
					const fresh = caption.textContent !== text;
					if (fresh) caption.textContent = text;
					caption.style.opacity = String(now.up);
					// The longest line there is keeps to two rows, or large text would cover the stone.
					caption.style.fontSize = `min(${18 * ctx.settings.get().textScale}px, 4vw)`;
					if (fresh || !foot) foot = caption.offsetHeight + parseFloat(getComputedStyle(caption).bottom);
				}
			}
		},
		dispose() {
			clear();
			ctx.entities.warnings = null;
			title?.dispose();
			offMotion();
		},
	};
}
