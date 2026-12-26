import type { GameContext, GameSystem } from '@core/context';
import { prefersReducedMotion } from '@core/motion';
import type { Rng } from '@core/rng';
import type { RoomId, Vec3 } from '@core/types';
import { Drain } from '@art/look/drain';
import { Debris } from './debris';
import { Fall } from './fall';
import { Marks } from './marks';
import { PauseBudget } from './pause';
import {
	debrisMaterialFor,
	HEAVY_DAMAGE,
	IMPACT_RECIPE,
	MAX_SCUFFS_PER_ROOM,
	MAX_SHAKE,
	RECIPES,
	REDUCED_MOTION_SHAKE,
	smashSoundFor,
	type DebrisMaterial,
	type Recipe,
	type RecipeId,
	type SoundId,
} from './recipes';
import { addScuff, ScuffLayer } from './scuffs';
import { Shake } from './shake';
import { Sparks } from './sparks';

const UP: Vec3 = { x: 0, y: 1, z: 0 };

/** Same sound requested again within this many game seconds is dropped, so a coin spray isn't a wall of noise. */
const SOUND_GAP = 0.03;

/** Frames to draw the warm-up for, and one to take it away. Three draws shadows with the lights of the frame before, so one is too few in a new room. */
const WARM_FRAMES = 4;

/**
 * juice/ (#3): the feel layer. Turns gameplay events and `fx:*` requests into
 * hit-stop, screen shake, debris, sparks, sound requests (`fx:sound`, which
 * audio/ plays), rumble and scuff marks that persist in the kingdom save.
 * Tuning is in recipes.ts.
 */
export function createJuiceSystem(): GameSystem {
	let ctx: GameContext;
	let rng: Rng;
	let debris: Debris;
	let sparks: Sparks;
	const marks = new Marks();
	const pauses = new PauseBudget();
	const fall = new Fall();
	let drain: Drain | null = null;
	/** Frames left to draw an empty one of each effect for, so no shader is built mid-fight. */
	let warm = 0;
	/** The way the last blow on an enemy went: `enemy:died` follows its `enemy:hit` and doesn't say. */
	let lastBlow: Vec3 = UP;
	/** The enemy whose armour just came off: the `enemy:hit` that did it comes next. */
	let broken: string | null = null;
	const shake = new Shake(MAX_SHAKE);
	const scuffs = new ScuffLayer();
	const lastSound = new Map<SoundId, number>();
	/** Cues asked of audio/, for the debug hook. */
	const sounds: Partial<Record<SoundId, number>> = {};
	/** Prop ids already reacted to, so `breakable:smashed` + `wall:broken` for one wall play once. */
	const handled = new Map<string, number>();
	/** Smashes this tick, so a dash through a row of pots shares one debris budget. */
	let smashTick = -1;
	let smashesThisTick = 0;
	/** The pause already given this tick. */
	let pauseTick = -1;
	let pausedFor = 0;
	const offs: (() => void)[] = [];
	const stats = { hitStops: 0, lastHitStop: 0, rumbles: 0, impacts: 0 };

	function shakeMultiplier(): number {
		return ctx.settings.get().screenShake * (prefersReducedMotion() ? REDUCED_MOTION_SHAKE : 1);
	}

	function hitStop(frames: number, sure = false): void {
		if (frames <= 0) return;
		// Blows that land in one step share one pause, so only the longest is paid for.
		if (pauseTick !== ctx.time.tick) {
			pauseTick = ctx.time.tick;
			pausedFor = 0;
		}
		const given = pauses.take(frames - pausedFor);
		const extra = sure ? frames - pausedFor : given;
		stats.hitStops++;
		if (extra <= 0) return;
		pausedFor += extra;
		ctx.time.hitStop(pausedFor);
		stats.lastHitStop = pausedFor;
	}

	function rumble(strong: number, weak: number, durationMs: number): void {
		if (!ctx.settings.get().rumble) return;
		stats.rumbles++;
		ctx.input.rumble(Math.min(1, strong), Math.min(1, weak), durationMs);
	}

	/** juice/ decides when a recipe sounds; audio/ owns how it sounds (pitch, pan, mix). */
	function sound(id: SoundId, at: Vec3, strength: number): void {
		const now = ctx.time.elapsed;
		const last = lastSound.get(id);
		if (last !== undefined && now - last < SOUND_GAP && now >= last) return;
		lastSound.set(id, now);
		sounds[id] = (sounds[id] ?? 0) + 1;
		ctx.bus.emit('fx:sound', { cue: id, position: at, strength });
	}

	/** First reaction to `id` wins for a short window. */
	function firstTime(id: string): boolean {
		const tick = ctx.time.tick;
		const seen = handled.get(id);
		if (seen !== undefined && tick - seen < 30) return false;
		handled.set(id, tick);
		if (handled.size > 64) for (const [k, t] of handled) if (tick - t >= 30) handled.delete(k);
		return true;
	}

	/** combat/ ids damageables `<room>:<prop>`, world/ reports bare prop ids. One key for both. */
	const propKey = (roomId: RoomId, id: string) => (id.startsWith(`${roomId}:`) ? id : `${roomId}:${id}`);

	/** Debris multiplier for the next smash this tick: 1, 1/2, 1/3... */
	function smashShare(): number {
		if (smashTick !== ctx.time.tick) {
			smashTick = ctx.time.tick;
			smashesThisTick = 0;
		}
		return 1 / ++smashesThisTick;
	}

	interface Overrides {
		material?: DebrisMaterial;
		debrisScale?: number;
		roomId?: RoomId | null;
		sound?: SoundId;
		/** False leaves the drawn mark out. */
		mark?: boolean;
	}

	const contactAt = { x: 0, y: 0, z: 0 };
	/** Where a blow along `direction` meets a body at `at`: its near side, at chest height. */
	function contact(at: Vec3, direction: Vec3): Vec3 {
		contactAt.x = at.x - direction.x * 0.3;
		contactAt.y = Math.max(at.y, 0.7);
		contactAt.z = at.z - direction.z * 0.3;
		return contactAt;
	}

	/** Play a recipe at `at`. `scale` (fx:impact strength) scales shake, debris, sparks and loudness. */
	function play(id: RecipeId, at: Vec3, direction: Vec3 = UP, scale = 1, o: Overrides = {}): void {
		const r: Recipe = RECIPES[id];
		stats.impacts++;
		if (r.hitStop) hitStop(Math.round(r.hitStop * Math.min(1.5, Math.max(0.5, scale))), r.sure);
		if (r.shake) shake.add(r.shake * scale);
		if (r.kick) shake.kick(direction, r.kick * Math.min(1.5, scale));
		if (r.mark && o.mark !== false) marks.show(r.mark.kind, contact(at, direction), direction, r.mark.scale * Math.min(1.2, Math.max(0.7, scale)), ctx.camera);
		if (r.debris) debris.burst(at, direction, Math.max(1, Math.round(r.debris.count * scale * (o.debrisScale ?? 1))), r.debris.speed, o.material ?? r.debris.material ?? 'pot');
		if (r.sparks) sparks.burst(r.sparks.kind, at, Math.round(r.sparks.count * scale), direction === UP ? null : direction);
		if (r.flash) sparks.pop(at, r.flash * Math.min(1.5, scale));
		const cue = o.sound ?? r.sound;
		if (cue) sound(cue, at, scale);
		if (r.rumble) rumble(r.rumble.strong * scale, r.rumble.weak * scale, r.rumble.durationMs);
		if (r.scuff) mark(o.roomId ?? ctx.entities.currentRoomId, at, r.scuff.kind, r.scuff.r * rng.range(0.85, 1.15));
	}

	/** Record a persistent mark in the save and draw it if the heir is in that room. */
	function mark(roomId: RoomId | null, at: Vec3, kind: 'scuff' | 'scorch' | 'crack', r: number): void {
		if (!roomId) return;
		const generation = ctx.kingdom.get().generation;
		const scuff = { x: round2(at.x), z: round2(at.z), r: round2(r), kind, generation };
		ctx.kingdom.update(() => addScuff(ctx.kingdom.room(roomId).scuffs, scuff, MAX_SCUFFS_PER_ROOM));
		if (roomId === ctx.entities.currentRoomId) {
			// Rebuild when the cap dropped an old mark, so the floor matches the save.
			const list = ctx.kingdom.room(roomId).scuffs;
			if (list.length < scuffs.count + 1) scuffs.rebuild(list, generation);
			else scuffs.add(scuff, generation);
		}
	}

	function endFall(): void {
		fall.end();
		ctx.time.slow = 1;
	}

	function showRoom(roomId: RoomId): void {
		debris.clear();
		sparks.clear();
		marks.clear();
		shake.reset();
		scuffs.rebuild(ctx.kingdom.room(roomId).scuffs, ctx.kingdom.get().generation);
		// Again with the room's own lights: a shard's shadow has a shader too, and no light casts one before a room is in.
		warm = WARM_FRAMES;
	}

	return {
		id: 'juice',
		init(c) {
			ctx = c;
			rng = c.rng.fork('juice');
			debris = new Debris(c.physics.rapier, c.physics.world, rng.fork('debris'));
			sparks = new Sparks(rng.fork('sparks'));
			if (c.renderer) drain = new Drain(c.renderer);
			c.scene.add(debris.group, sparks.mesh, sparks.puffs, sparks.light, marks.group, scuffs.group);
			c.camera.userData.shake = shake.offset;
			// Every effect is drawn too small to see on the first frames (`warm`): compiling ahead builds a variant the real draw doesn't use.
			warm = WARM_FRAMES;

			const { bus } = c;
			offs.push(
				// Requests from any system.
				bus.on('fx:hitstop', ({ frames }) => hitStop(frames)),
				bus.on('fx:shake', ({ strength, durationMs }) => shake.add(strength, durationMs / 1000)),
				bus.on('fx:rumble', ({ strong, weak, durationMs }) => rumble(strong, weak, durationMs)),
				bus.on('fx:puff', ({ position, strength }) => play('puff', position, UP, strength)),
				bus.on('fx:impact', ({ position, strength, kind }) => play(IMPACT_RECIPE[kind], position, UP, strength)),

				// Gameplay outcomes.
				bus.on('breakable:smashed', ({ id, kind, roomId, position, direction }) => {
					if (!firstTime(propKey(roomId, id))) return;
					const wall = debrisMaterialFor(kind) === 'stone';
					play(wall ? 'wall' : 'smash', position, direction, 1, { roomId, material: debrisMaterialFor(kind), debrisScale: smashShare(), sound: smashSoundFor(kind) });
				}),
				bus.on('wall:broken', ({ id, roomId, position }) => {
					if (firstTime(propKey(roomId, id))) play('wall', position, UP, 1, { roomId, debrisScale: smashShare() });
				}),
				// A breakable that survives a hit (cracked wall) still answers, so the swing reads as connecting.
				bus.on('combat:hit', ({ targetId, team, position }) => {
					if (team !== 'neutral' || (ctx.entities.damageables.get(targetId)?.health ?? 0) <= 0) return;
					play('chip', position);
				}),
				// A swarm critter's own flash or shake answers a hit, and its death shares the tick's budget like a row of
				// pots, so a swing or dash through the cloud doesn't stack. A killing blow is never a shrug.
				bus.on('enemy:armour-broken', ({ id }) => (broken = id)),
				bus.on('enemy:hit', ({ id, kind, amount, remaining, position, direction, shrugged }) => {
					lastBlow = direction;
					if (kind === 'swarm') return;
					const broke = broken === id;
					broken = null;
					const recipe = broke ? 'armourBroken' : shrugged && remaining > 0 ? 'shrugged' : amount >= HEAVY_DAMAGE ? 'enemyHitHeavy' : 'enemyHit';
					// A killing blow gets the kill's mark, which comes right after.
					play(recipe, position, direction, 1, { mark: broke || remaining > 0 });
				}),
				// magic/'s Ember: burns leave a scorch, which generation/ and the next heir see.
				bus.on('spell:attack', ({ origin, direction, burns }) => {
					if (burns) play('ember', origin, direction);
				}),
				bus.on('enemy:died', ({ kind, roomId, position }) => {
					if (kind === 'swarm') play('swarmDied', position, lastBlow, smashShare(), { roomId });
					else play('enemyDied', position, lastBlow, 1, { roomId });
				}),
				bus.on('player:damaged', ({ position, sourceId }) => {
					const from = ctx.entities.damageables.get(sourceId)?.position();
					play('playerDamaged', position, from ? away(from, position) : UP);
				}),
				// The last blow the shield can take splits it.
				bus.on('gift:blocked', ({ left, position, direction: blow = UP }) => {
					// Set back by what `contact` brings forward, so the mark sits on the boards and not past whoever struck them.
					play('blocked', { x: position.x + blow.x * 0.3, y: position.y, z: position.z + blow.z * 0.3 }, blow, 1, { debrisScale: left > 0 ? 1 : 3 });
				}),
				bus.on('player:died', ({ roomId, position }) => {
					play('playerDied', position, UP, 1, { roomId });
					fall.start();
				}),
				bus.on('heir:hurried', () => fall.hurry()),
				bus.on('run:started', endFall),
				bus.on('kingdom:reset', endFall),
				// Dust kicks out behind the heir.
				bus.on('player:dash', ({ from, direction }) => play('dash', from, { x: -direction.x, y: 0, z: -direction.z })),
				bus.on('loot:dropped', ({ position }) => play('lootDropped', position)),
				bus.on('loot:picked', ({ position }) => {
					play('lootPicked', position);
					const heir = ctx.entities.player;
					if (heir) sparks.burst('pickup', position, 4, null, heir.position);
				}),

				// Rooms and the shell.
				bus.on('room:entered', ({ roomId }) => showRoom(roomId)),
				bus.on('room:exited', () => debris.clear()),
				bus.on('kingdom:reset', () => scuffs.clear()),
			);

			c.debug.expose('juice', () => ({
				trauma: shake.trauma,
				shakeOffset: { ...shake.offset },
				shakeMultiplier: shakeMultiplier(),
				reducedMotion: prefersReducedMotion(),
				marks: marks.showing,
				debris: debris.count,
				sparks: sparks.count,
				flash: sparks.flashIntensity,
				scuffs: scuffs.count,
				sfx: { ...sounds },
				fall: { on: fall.on, slow: fall.slow, drained: round2(fall.drained) },
				...stats,
			}));
			// Hand-stepped frames pass no real time, so a test that plays a whole fight has to hand it over.
			c.debug.action('refillPauses', (frames: number) => pauses.update(frames / 60));
		},
		frame(_alpha, realDt) {
			// Real time, so all of this keeps moving through hit-stop.
			const frozen = ctx.time.inHitStop;
			pauses.update(realDt);
			// Nothing falls while the game is paused.
			if (fall.on && ctx.time.speed > 0) fall.update(realDt);
			ctx.time.slow = fall.slow;
			const slowed = realDt * fall.slow;
			shake.update(realDt, shakeMultiplier(), frozen);
			sparks.update(slowed);
			marks.update(slowed, frozen);
			debris.sync(slowed);
			if (warm > 0) {
				// Through the real draw, whatever passes that goes through, on the frames a load hides.
				const on = --warm > 0;
				marks.warm(on);
				debris.warm(on);
				sparks.warm(on);
				scuffs.warm(on);
			}
		},
		overdraw() {
			const heir = ctx.entities.player?.object;
			if (!drain || !heir) return;
			// Also at no strength on a room's first frames, so a death builds no shader.
			if (fall.on || warm > 0) drain.render(ctx.camera, heir, fall.drained, prefersReducedMotion());
		},
		dispose() {
			for (const off of offs) off();
			drain?.dispose();
			debris.dispose();
			sparks.dispose();
			marks.dispose();
			scuffs.dispose();
			ctx.scene.remove(debris.group, sparks.mesh, sparks.puffs, sparks.light, marks.group, scuffs.group);
		},
	};
}

/** Unit XZ from `from` to `to`; straight up when they share a spot. */
function away(from: Vec3, to: Vec3): Vec3 {
	const x = to.x - from.x;
	const z = to.z - from.z;
	const l = Math.hypot(x, z);
	return l < 1e-4 ? UP : { x: x / l, y: 0, z: z / l };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
