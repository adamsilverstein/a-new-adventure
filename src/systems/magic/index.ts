import type { GameContext, GameSystem } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { HeirMods, ItemSource, RoomId, Vec3 } from '@core/types';
import { registerStrings } from '@core/strings';
import type { Mesh } from 'three';
import { ROOMS } from '../world/rooms';
import { spawnDevBramble } from './dev';
import { addsCopy, backfillFinds, chestItem, modsFor, shrineOffer, stacksFrom } from './rules';
import { BOLT, canCast, stepBolt, type Bolt } from './spell';
import { BoltView, BurstView } from './views';

const STRINGS: Record<string, string> = {
	'item.founders-gauntlets': 'Founder\'s gauntlets',
	'item.ember-charm': 'Ember charm',
	'item.fleet-feather': 'Fleet feather',
	'item.lodestone': 'Lodestone',
	'item.heartwood-acorn': 'Heartwood acorn',
	'item.ancestor-blade': 'Ancestor\'s blade',
	// One line on what each does, under its name on hud/'s toast (#215).
	'item.founders-gauntlets.desc': 'Your finishing blow and dash strike hit harder and wider.',
	'item.ember-charm.desc': 'Cast to throw a bolt of fire.',
	'item.fleet-feather.desc': 'Your dash carries further.',
	'item.lodestone.desc': 'Coins fly to you from further away.',
	'item.heartwood-acorn.desc': 'Adds half a heart.',
	'item.ancestor-blade.desc': 'Your sword hits harder.',
	'prompt.shrine': 'Receive',
};

/** How close the heir must stand to a shrine to use it. */
const SHRINE_REACH = 1.6;

/** Persisted in `kingdom.systems.magic`. */
interface MagicSlice {
	/** The shrine's item per generation, fixed the first time that generation starts. */
	offers: Record<number, string>;
	/** Generations whose heir has taken the shrine's item. Optional: saves from before #64 lack it. */
	taken?: number[];
}

interface LiveBolt {
	bolt: Bolt;
	view: BoltView;
}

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
	/** Unregisters the current room's shrine interactables. */
	let shrines: (() => void)[] = [];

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

	const shrineTaken = () => (slice.taken ?? []).includes(ctx.kingdom.get().generation);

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
					prompt: 'prompt.shrine',
					enabled: () => !shrineTaken(),
					interact: () => ctx.bus.emit('chest:opened', { chestId: prop.id, kind: 'shrine', roomId: room, position }),
				}),
			);
		}
	}

	function openShrine(): void {
		const generation = ctx.kingdom.get().generation;
		const taken = (slice.taken ??= []);
		if (taken.includes(generation)) return;
		taken.push(generation);
		grant(offerFor(generation), 'shrine');
	}

	function cast(origin: Vec3, direction: Vec3): void {
		const spell = mods.spell;
		if (!spell || !canCast(now(), lastCast, spell.cooldownMs)) return;
		lastCast = now();
		const len = Math.hypot(direction.x, direction.z) || 1;
		const dir = { x: direction.x / len, y: 0, z: direction.z / len };
		const id = `${spell.id}#${++casts}`;
		const bolt: Bolt = { id, spell: { ...spell }, x: origin.x + dir.x * BOLT.muzzle, z: origin.z + dir.z * BOLT.muzzle, dx: dir.x, dz: dir.z, travelled: 0 };
		const view = new BoltView(BOLT.height);
		view.place(bolt.x, bolt.z);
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

	/** Anything the heir could hit, in this room. */
	function touches(x: number, z: number, r: number): boolean {
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (target.team === 'player' || target.health <= 0 || target.roomId !== room) continue;
			const p = target.position();
			if (Math.hypot(p.x - x, p.z - z) <= r + target.radius) return true;
		}
		return false;
	}

	function burst(bolt: Bolt, x: number, z: number): void {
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
		});
		const view = new BurstView(x, BOLT.height, z, spell.radius);
		ctx.scene.add(view.mesh);
		bursts.push(view);
	}

	function backfill(): void {
		const missing = backfillFinds(ctx.kingdom.get());
		if (missing.length === 0) return;
		ctx.kingdom.update((s) => {
			s.finds.push(...missing);
		});
	}

	function offerFor(generation: number): string {
		let offer = slice.offers[generation];
		if (!offer) {
			offer = shrineOffer(ctx.kingdom.get().seed, generation, stacks());
			slice.offers[generation] = offer;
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

	return {
		id: 'magic',
		init(c) {
			ctx = c;
			registerStrings(STRINGS);
			slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
				roomId = null;
				clearBolts();
			});

			// Before world, player and combat in the system order, so they all see the mods before the run begins.
			c.bus.on('run:started', ({ generation }) => {
				backfill();
				offerFor(generation);
				ctx.kingdom.save();
				lastCast = null;
				clearBolts();
				announce();
			});
			c.bus.on('room:entered', (e) => {
				roomId = e.roomId;
				registerShrines(e.roomId, e.stateId);
			});
			c.bus.on('room:exited', clearBolts);
			c.bus.on('item:granted', ({ itemId, source }) => record(itemId, source));
			c.bus.on('player:cast', ({ origin, direction }) => cast(origin, direction));
			c.bus.on('chest:opened', ({ chestId, kind, roomId: room }) => {
				if (kind === 'shrine') return openShrine();
				if (kind !== 'normal') return;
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
					shrineTaken: shrineTaken(),
					cooldownLeftMs: mods.spell && lastCast !== null ? Math.max(0, mods.spell.cooldownMs - (now() - lastCast)) : 0,
					bolts: [...bolts.values()].map(({ bolt }) => ({ id: bolt.id, x: bolt.x, z: bolt.z, travelled: bolt.travelled })),
				};
			});
			c.debug.action('devBramble', ((x: number, z: number) => spawnDevBramble(c, x, z)) as never);
		},
		update(dt) {
			for (const { bolt } of [...bolts.values()]) {
				const step = stepBolt(bolt, dt, wallAt, touches);
				if (step.kind === 'flying') continue;
				if (step.kind === 'burst') burst(bolt, step.x, step.z);
				removeBolt(bolt.id);
			}
		},
		frame(_alpha, realDt) {
			for (const { bolt, view } of bolts.values()) {
				view.place(bolt.x, bolt.z);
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
			clearBolts();
		},
	};
}
