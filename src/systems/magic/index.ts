import type { GameContext, GameSystem } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { HeirMods, ItemSource, RoomId, Vec3 } from '@core/types';
import { registerStrings } from '@core/strings';
import type { Mesh } from 'three';
import { ROOMS } from '../world/rooms';
import { spawnDevBramble } from './dev';
import { addsCopy, backfillFinds, chestItem, modsFor, roomGift, shrineOffer, shrinePoolFor, stacksFrom, type ShrinePool } from './rules';
import { BOLT, canCast, skipBolt, stepBolt, type Bolt, type SkipTarget } from './spell';
import { BoltView, BurstView, castWarmUp } from './views';

const STRINGS: Record<string, string> = {
	'item.founders-gauntlets': 'Founder\'s gauntlets',
	'item.ember-charm': 'Ember charm',
	'item.fleet-feather': 'Fleet feather',
	'item.lodestone': 'Lodestone',
	'item.heartwood-acorn': 'Heartwood acorn',
	'item.ancestor-blade': 'Ancestor\'s blade',
	// One line on what each does, under its name on hud/'s toast (#215).
	'item.founders-gauntlets.desc': 'Your third swing, and a swing out of a dash, hit harder.',
	'item.ember-charm.desc': 'Cast to throw a bolt of fire.',
	'item.fleet-feather.desc': 'Your dash carries further.',
	'item.lodestone.desc': 'Coins fly to you from further away.',
	'item.heartwood-acorn.desc': 'Adds half a heart.',
	'item.ancestor-blade.desc': 'Your sword hits harder.',
	'prompt.shrine': 'Receive',
	'prompt.rest': 'Rest',
};

/**
 * M3a's items batch: name, find line (the toast) and family-tree line.
 * PLACEHOLDER: pending the style guide (#265); the batch is redrafted against it.
 */
const RIVER_ITEM_STRINGS: Record<string, string> = {
	'item.kingfisher-feather': 'Kingfisher feather',
	'item.kingfisher-feather.desc': 'Dash twice before you tire.',
	'item.kingfisher-feather.tree': 'Found a kingfisher feather in the fisher\'s hut.',
	'item.skipping-stone': 'Skipping stone',
	'item.skipping-stone.desc': 'Your ember bolts skip on to a second foe.',
	'item.skipping-stone.tree': 'Was given a skipping stone on Heron island.',
	'item.reed-whistle': 'Reed whistle',
	'item.reed-whistle.desc': 'More time to send a bolt back.',
	'item.reed-whistle.tree': 'Was given a reed whistle on Heron island.',
	'item.willow-band': 'Willow band',
	'item.willow-band.desc': 'Clear a room to win back a quarter heart.',
	'item.willow-band.tree': 'Was given a willow band on Heron island.',
	'item.ferrymans-coin': 'Ferryman\'s coin',
	'item.ferrymans-coin.desc': 'Coins recovered where an heir fell are worth more.',
	'item.ferrymans-coin.tree': 'Was given the ferryman\'s coin once the ferry ran again.',
	'item.lantern-moth': 'Lantern moth',
	'item.lantern-moth.desc': 'Hidden chests nearby glint through walls.',
	'item.lantern-moth.tree': 'Found a lantern moth in the otter holt.',
	'item.bridge-iron': 'Bridge iron',
	'item.bridge-iron.desc': 'Your third swing hits harder.',
	'item.bridge-iron.tree': 'Was given the bridge iron by the troll.',
};

/** How close the heir must stand to a shrine to use it. */
const SHRINE_REACH = 2;
/** The rest before each guardian (#806), and the hearts it gives each heir, once: at the ring's shrine, and by the river at a cold fire. */
const RESTS: Readonly<Record<RoomId, number>> = { 'mushroom-ring': 1, 'bridge-foot': 1 };
/** The block an heir lights to rest, in a room of `RESTS` without a shrine. */
const FIRE_RING = 'fire-ring';
/** Frames the first cast's shapes are drawn at no size for, in a new room: as enemies/ and juice/ do. */
const WARM_FRAMES = 4;

/** One shrine's offers and takings. */
interface ShrineSlice {
	/** The shrine's item per generation, fixed the first time that generation starts. */
	offers: Record<number, string>;
	/** Generations whose heir has taken the shrine's item. Optional: saves from before #64 lack it. */
	taken?: number[];
}

/** Persisted in `kingdom.systems.magic`: the forest shrine at the top level (M2's shape), the river's under `river`. */
interface MagicSlice extends ShrineSlice {
	/** Optional: M2 saves lack it. */
	river?: ShrineSlice;
	/** The last generation that rested in each room of `RESTS`. */
	rested?: Record<RoomId, number>;
}

interface LiveBolt {
	bolt: Bolt;
	view: BoltView;
}

/** The find that gives the heir a spell. */
const FIRST_CHARM = 'ember-charm';

/**
 * magic/ (#56, #64): the family's items and what they add up to. Records every
 * `item:granted` in `kingdom.items` and `.finds` (the only writer of both),
 * announces the combined `HeirMods` on `magic:changed`, grants the ember chest
 * and the shrine, and flies spell bolts: `spell:attack` on contact, which
 * combat/ resolves.
 */
export function createMagicSystem(): GameSystem {
	let ctx: GameContext;
	let slice: MagicSlice;
	let roomId: RoomId | null = null;
	let mods: HeirMods = modsFor({});
	/** Game-clock ms of the last cast that fired. */
	let lastCast: number | null = null;
	let casts = 0;
	const bolts = new Map<string, LiveBolt>();
	const bursts: BurstView[] = [];
	/** An ambush is on in this room, or about to be. */
	let ambushed = false;
	/** Unregisters the current room's shrine and fire interactables. */
	let shrines: (() => void)[] = [];
	/** The willow band has paid out for this room visit. */
	let clearHealed = false;
	/** Damageable ids of guardians that have yielded this visit: beaten, though still alive. */
	const yielded = new Set<string>();

	const stacks = () => stacksFrom(ctx.kingdom.get().finds);
	const now = () => ctx.time.elapsed * 1000;

	function announce(): void {
		const current = stacks();
		mods = modsFor(current);
		ctx.bus.emit('magic:changed', { items: [...ctx.kingdom.get().items], stacks: current, mods });
	}

	function grant(itemId: string, source: ItemSource): void {
		ctx.bus.emit('item:granted', { itemId, source, stack: (stacks()[itemId] ?? 0) + 1 });
	}

	const shrineSlice = (pool: ShrinePool): ShrineSlice => (pool === 'forest' ? slice : (slice.river ??= { offers: {} }));
	const poolOf = (room: RoomId): ShrinePool => shrinePoolFor(ROOMS[room]?.area);
	const shrineTaken = (pool: ShrinePool = 'forest') => (shrineSlice(pool).taken ?? []).includes(ctx.kingdom.get().generation);

	const rested = (room: RoomId) => slice.rested?.[room] === ctx.kingdom.get().generation;

	/** Whether anyone in this room still stands against the heir. */
	function foesUp(room: RoomId): boolean {
		for (const d of ctx.entities.damageables.all()) if (d.team === 'enemy' && d.health > 0 && d.roomId === room && !yielded.has(d.id)) return true;
		return false;
	}

	/** Whether a rest here would do the heir good, and is still theirs to take. Nobody rests in a fight. */
	function restWaits(room: RoomId): boolean {
		const heir = ctx.entities.damageables.get('player');
		return room in RESTS && !!heir && heir.health > 0 && heir.health < heir.maxHealth && !rested(room) && !ambushed && !foesUp(room);
	}

	/** Kept for later by an heir with nothing to mend. */
	function rest(room: RoomId): void {
		if (!restWaits(room)) return;
		(slice.rested ??= {})[room] = ctx.kingdom.get().generation;
		ctx.bus.emit('heal:request', { amount: RESTS[room]!, sourceId: `rest:${room}` });
		ctx.kingdom.save();
	}

	/** The cold fire by the river: lit and rested at in one press, and burning for the rest of this heir's life. */
	function registerFire(room: RoomId, stateId: string): void {
		if (!(room in RESTS)) return;
		const def = ROOMS[room];
		const ring = (def?.states[stateId] ?? def?.states.base)?.blocks.find((b) => b.id === FIRE_RING);
		if (!ring) return;
		const light = (fresh: boolean) => ctx.bus.emit('fire:light', { roomId: room, blockId: FIRE_RING, fresh });
		if (rested(room)) light(false);
		const position = { x: ring.x, y: 0, z: ring.z };
		shrines.push(
			ctx.entities.interactables.add({
				id: `${room}:${FIRE_RING}`,
				roomId: room,
				position: () => position,
				radius: SHRINE_REACH,
				prompt: 'prompt.rest',
				labelled: true,
				enabled: () => restWaits(room),
				interact: () => {
					if (!restWaits(room)) return;
					rest(room);
					light(true);
				},
			}),
		);
	}

	/** world/ builds the shrine's plinth; magic/ makes it usable, since it owns the offer. */
	function registerShrines(room: RoomId, stateId: string): void {
		for (const off of shrines) off();
		shrines = [];
		const def = ROOMS[room];
		const state = def?.states[stateId] ?? def?.states.base;
		for (const prop of state?.props ?? []) {
			if (prop.kind !== 'shrine') continue;
			const position = { x: prop.x, y: 0, z: prop.z };
			shrines.push(
				ctx.entities.interactables.add({
					id: `${room}:${prop.id}`,
					roomId: room,
					position: () => position,
					radius: SHRINE_REACH,
					get prompt() {
						return shrineTaken(poolOf(room)) ? 'prompt.rest' : 'prompt.shrine';
					},
					// In words on touch too: a bare hand by an old stone says nothing (#806).
					labelled: true,
					enabled: () => !shrineTaken(poolOf(room)) || restWaits(room),
					interact: () => shrineTaken(poolOf(room)) ? rest(room) : ctx.bus.emit('chest:opened', { chestId: prop.id, kind: 'shrine', roomId: room, position }),
				}),
			);
		}
	}

	/** Each shrine gives one item per generation. */
	function openShrine(room: RoomId): void {
		const pool = poolOf(room);
		const generation = ctx.kingdom.get().generation;
		const taken = (shrineSlice(pool).taken ??= []);
		if (taken.includes(generation)) return;
		taken.push(generation);
		grant(offerFor(generation, pool), 'shrine');
		rest(room);
	}

	function cast(origin: Vec3, direction: Vec3): void {
		const spell = mods.spell;
		if (!spell || !canCast(now(), lastCast, spell.cooldownMs)) return;
		lastCast = now();
		const len = Math.hypot(direction.x, direction.z) || 1;
		const dir = { x: direction.x / len, y: 0, z: direction.z / len };
		const id = `${spell.id}#${++casts}`;
		const bolt: Bolt = { id, spell: { ...spell }, x: origin.x + dir.x * BOLT.muzzle, z: origin.z + dir.z * BOLT.muzzle, dx: dir.x, dz: dir.z, travelled: 0, skips: spell.bounces ?? 0, struck: [] };
		const view = new BoltView(BOLT.height);
		view.place(bolt.x, bolt.z, bolt.dx, bolt.dz);
		ctx.scene.add(view.group, ...view.embers);
		bolts.set(id, { bolt, view });
		ctx.bus.emit('spell:cast', { spellId: spell.id, origin: { x: bolt.x, y: BOLT.height, z: bolt.z }, direction: dir, cooldownMs: spell.cooldownMs });
	}

	function removeBolt(id: string): void {
		const live = bolts.get(id);
		if (!live) return;
		ctx.scene.remove(live.view.group, ...(live.view.embers as Mesh[]));
		bolts.delete(id);
	}

	function clearBolts(): void {
		for (const id of [...bolts.keys()]) removeBolt(id);
	}

	/** Distance to the first static collider along the move, or null. */
	function wallAt(x: number, z: number, dx: number, dz: number, distance: number): number | null {
		const physics = ctx.physics;
		if (!physics) return null;
		const ray = new physics.rapier.Ray({ x, y: BOLT.height, z }, { x: dx, y: 0, z: dz });
		const hit = physics.world.castRay(ray, distance + BOLT.radius, true, physics.rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.projectile, Layer.static));
		return hit ? hit.timeOfImpact : null;
	}

	/** How far a bolt rises over a low wall, which doesn't stop it (#748): highest above the wall itself. */
	function liftOf({ x, z, dx, dz }: Bolt): number {
		const { physics } = ctx;
		if (!physics) return 0;
		const { near, height } = BOLT.hop;
		const ray = new physics.rapier.Ray({ x: x - dx * near, y: BOLT.height, z: z - dz * near }, { x: dx, y: 0, z: dz });
		const hit = physics.world.castRay(ray, near * 2, true, physics.rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.static, Layer.static), undefined, undefined, (c) => (c.collisionGroups() & Layer.projectile) === 0);
		return hit ? height * (1 - Math.abs(hit.timeOfImpact - near) / near) : 0;
	}

	/** Anything the heir could hit, in this room, that the bolt hasn't already struck. */
	function touches(x: number, z: number, r: number, struck: readonly string[] = []): boolean {
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (target.team === 'player' || target.health <= 0 || target.roomId !== room || struck.includes(target.id)) continue;
			const p = target.position();
			if (Math.hypot(p.x - x, p.z - z) <= r + target.radius) return true;
		}
		return false;
	}

	/** Foes in this room a skipping bolt can go on to. */
	function skipTargets(): SkipTarget[] {
		const room = ctx.entities.currentRoomId;
		const out: SkipTarget[] = [];
		for (const target of ctx.entities.damageables.all()) {
			if (target.team !== 'enemy' || target.health <= 0 || target.roomId !== room) continue;
			const p = target.position();
			out.push({ id: target.id, x: p.x, z: p.z });
		}
		return out;
	}

	/** Note what a burst at x, z caught, so a skip goes on to someone new. */
	function strike(bolt: Bolt, x: number, z: number): void {
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (target.team === 'player' || target.roomId !== room || bolt.struck.includes(target.id)) continue;
			const p = target.position();
			if (Math.hypot(p.x - x, p.z - z) <= bolt.spell.radius + target.radius) bolt.struck.push(target.id);
		}
	}

	/** `spare`: what earlier bursts of a skipping bolt struck, so this one doesn't hit them again. */
	function burst(bolt: Bolt, x: number, z: number, spare: string[] = []): void {
		const { spell } = bolt;
		ctx.bus.emit('spell:attack', {
			id: bolt.id,
			spellId: spell.id,
			origin: { x, y: 0.5, z },
			direction: { x: bolt.dx, y: 0, z: bolt.dz },
			radius: spell.radius,
			damage: spell.damage,
			knockback: BOLT.knockback,
			burns: true,
			...(spare.length > 0 && { spare }),
		});
		const view = new BurstView(x, BOLT.height, z, spell.radius);
		ctx.scene.add(view.mesh);
		bursts.push(view);
	}

	/**
	 * The willow band: a heart back (in quarters) once a room's last foe is down
	 * or has yielded (#322). Once per visit, so slaying a kneeling guardian pays nothing more.
	 */
	function healOnClear(room: RoomId): void {
		if (mods.healOnClear <= 0 || clearHealed || room !== ctx.entities.currentRoomId || foesUp(room)) return;
		clearHealed = true;
		ctx.bus.emit('heal:request', { amount: mods.healOnClear, sourceId: 'willow-band' });
	}

	function backfill(): void {
		const missing = backfillFinds(ctx.kingdom.get());
		if (missing.length === 0) return;
		ctx.kingdom.update((s) => {
			s.finds.push(...missing);
		});
	}

	function offerFor(generation: number, pool: ShrinePool = 'forest'): string {
		const offers = shrineSlice(pool).offers;
		let offer = offers[generation];
		if (!offer) {
			const save = ctx.kingdom.get();
			// The waystone leads past the ember charm's own chest (#802), so the ring makes good a charm nobody took.
			const charm = pool === 'forest' && save.rooms['guardian-glade']?.visited && !stacks()[FIRST_CHARM];
			offer = charm ? FIRST_CHARM : shrineOffer(save.seed, generation, stacks(), pool);
			offers[generation] = offer;
		}
		return offer;
	}

	function record(itemId: string, source: ItemSource): void {
		ctx.kingdom.update((s) => {
			if (!s.items.includes(itemId)) s.items.push(itemId);
			if (addsCopy(itemId, source, s.finds)) {
				s.finds.push({ itemId, generation: s.generation, heirName: s.heir.name, roomId, source });
			}
		});
		ctx.kingdom.save();
		announce();
	}

	const warmUp = castWarmUp();
	/** Frames left to draw it for. */
	let warm = 0;

	return {
		id: 'magic',
		init(c) {
			ctx = c;
			registerStrings(STRINGS);
			registerStrings(RIVER_ITEM_STRINGS);
			slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
			c.scene.add(warmUp);
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
				roomId = null;
				clearBolts();
			});

			// Before world, player and combat in the system order, so they all see the mods before the run begins.
			c.bus.on('run:started', ({ generation }) => {
				backfill();
				offerFor(generation, 'forest');
				offerFor(generation, 'river');
				ctx.kingdom.save();
				lastCast = null;
				clearBolts();
				announce();
			});
			c.bus.on('room:entered', (e) => {
				roomId = e.roomId;
				warm = WARM_FRAMES;
				clearHealed = false;
				yielded.clear();
				ambushed = false;
				registerShrines(e.roomId, e.stateId);
				registerFire(e.roomId, e.stateId);
				const gift = roomGift(e.roomId, e.stateId, stacks());
				if (gift) grant(gift, 'gift');
			});
			c.bus.on('room:exited', clearBolts);
			c.bus.on('surprise:warned', ({ event }) => void (event === 'ambush' && (ambushed = true)));
			c.bus.on('surprise:called-off', () => void (ambushed = false));
			c.bus.on('surprise:ended', () => void (ambushed = false));
			c.bus.on('enemy:died', ({ roomId: room }) => healOnClear(room));
			// The fight is won at the kneel, before the spare-or-slay choice. guardian/'s body is `<roomId>:<guardianId>`.
			c.bus.on('guardian:yielded', ({ guardianId, roomId: room }) => {
				yielded.add(`${room}:${guardianId}`);
				healOnClear(room);
			});
			c.bus.on('item:granted', ({ itemId, source }) => record(itemId, source));
			c.bus.on('player:cast', ({ origin, direction }) => cast(origin, direction));
			c.bus.on('chest:opened', ({ chestId, kind, roomId: room }) => {
				if (kind === 'shrine') return openShrine(room);
				if (kind !== 'normal' && kind !== 'hidden') return;
				const itemId = chestItem(room, chestId, stacks());
				if (itemId) grant(itemId, 'chest');
			});

			c.debug.expose('magic', () => {
				const current = stacks();
				const generation = c.kingdom.get().generation;
				return {
					items: c.kingdom.get().items,
					stacks: current,
					mods: modsFor(current),
					offer: slice.offers[generation] ?? null,
					shrineTaken: shrineTaken('forest'),
					riverOffer: slice.river?.offers[generation] ?? null,
					riverShrineTaken: shrineTaken('river'),
					cooldownLeftMs: mods.spell && lastCast !== null ? Math.max(0, mods.spell.cooldownMs - (now() - lastCast)) : 0,
					bolts: [...bolts.values()].map(({ bolt }) => ({ id: bolt.id, x: bolt.x, z: bolt.z, travelled: bolt.travelled, skips: bolt.skips, struck: [...bolt.struck] })),
				};
			});
			c.debug.action('devBramble', ((x: number, z: number) => spawnDevBramble(c, x, z)) as never);
		},
		update(dt) {
			for (const { bolt } of [...bolts.values()]) {
				const step = stepBolt(bolt, dt, wallAt, (x, z, r) => touches(x, z, r, bolt.struck));
				if (step.kind === 'flying') continue;
				if (step.kind === 'burst') {
					// Struck before the burst lands, so a target it kills still counts as struck.
					const spare = [...bolt.struck];
					if (!step.wall) strike(bolt, step.x, step.z);
					burst(bolt, step.x, step.z, spare);
					// The skipping stone: a bolt that burst on a target goes on to the next.
					if (!step.wall && skipBolt(bolt, skipTargets())) continue;
				}
				removeBolt(bolt.id);
			}
		},
		frame(_alpha, realDt) {
			warmUp.visible = warm > 0;
			warm = Math.max(0, warm - 1);
			for (const { bolt, view } of bolts.values()) {
				view.place(bolt.x, bolt.z, bolt.dx, bolt.dz, liftOf(bolt));
				view.animate(realDt);
			}
			for (let i = bursts.length - 1; i >= 0; i--) {
				const b = bursts[i]!;
				if (b.animate(realDt)) continue;
				ctx.scene.remove(b.mesh);
				b.dispose();
				bursts.splice(i, 1);
			}
		},
		dispose() {
			warmUp.removeFromParent();
			clearBolts();
		},
	};
}
