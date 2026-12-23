import type { GameContext, GameSystem } from '@core/context';
import type { Rng } from '@core/rng';
import type { RoomId, Vec3 } from '@core/types';
import { Debris } from './debris';
import {
	debrisMaterialFor,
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
	const offs: (() => void)[] = [];
	let reducedMotion = false;
	const stats = { hitStops: 0, lastHitStop: 0, rumbles: 0, impacts: 0 };

	function shakeMultiplier(): number {
		return ctx.settings.get().screenShake * (reducedMotion ? REDUCED_MOTION_SHAKE : 1);
	}

	function hitStop(frames: number): void {
		if (frames <= 0) return;
		ctx.time.hitStop(frames);
		stats.hitStops++;
		stats.lastHitStop = frames;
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
	}

	/** Play a recipe at `at`. `scale` (fx:impact strength) scales shake, debris, sparks and loudness. */
	function play(id: RecipeId, at: Vec3, direction: Vec3 = UP, scale = 1, o: Overrides = {}): void {
		const r: Recipe = RECIPES[id];
		stats.impacts++;
		if (r.hitStop) hitStop(Math.round(r.hitStop * Math.min(1.5, Math.max(0.5, scale))));
		if (r.shake) shake.add(r.shake * scale);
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

	function showRoom(roomId: RoomId): void {
		debris.clear();
		sparks.clear();
		shake.reset();
		scuffs.rebuild(ctx.kingdom.room(roomId).scuffs, ctx.kingdom.get().generation);
	}

	return {
		id: 'juice',
		init(c) {
			ctx = c;
			rng = c.rng.fork('juice');
			debris = new Debris(c.physics.rapier, c.physics.world, rng.fork('debris'));
			sparks = new Sparks(rng.fork('sparks'));
			c.scene.add(debris.group, sparks.mesh, sparks.light, scuffs.group);
			c.camera.userData.shake = shake.offset;
			if (c.renderer) {
				const warm = debris.warmupMeshes();
				warm.forEach((m) => m.position.set(0, -50, 0));
				scuffs.add({ x: 0, z: 0, r: 0.1, kind: 'scuff', generation: 1 }, 1);
				c.scene.add(...warm);
				c.renderer.compile(c.scene, c.camera);
				c.scene.remove(...warm);
				scuffs.clear();
			}

			const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
			reducedMotion = mq?.matches ?? false;
			const onMotion = (e: MediaQueryListEvent) => (reducedMotion = e.matches);
			mq?.addEventListener('change', onMotion);
			offs.push(() => mq?.removeEventListener('change', onMotion));

			const { bus } = c;
			offs.push(
				// Requests from any system.
				bus.on('fx:hitstop', ({ frames }) => hitStop(frames)),
				bus.on('fx:shake', ({ strength, durationMs }) => shake.add(strength, durationMs / 1000)),
				bus.on('fx:rumble', ({ strong, weak, durationMs }) => rumble(strong, weak, durationMs)),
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
				bus.on('enemy:hit', ({ kind, remaining, position, direction, shrugged }) => {
					if (kind === 'swarm') return;
					play(shrugged && remaining > 0 ? 'shrugged' : 'enemyHit', position, direction);
				}),
				// magic/'s Ember: burns leave a scorch, which generation/ and the next heir see.
				bus.on('spell:attack', ({ origin, direction, burns }) => {
					if (burns) play('ember', origin, direction);
				}),
				bus.on('enemy:died', ({ kind, roomId, position }) => {
					if (kind === 'swarm') play('swarmDied', position, UP, smashShare(), { roomId });
					else play('enemyDied', position, UP, 1, { roomId });
				}),
				bus.on('player:damaged', ({ position }) => play('playerDamaged', position)),
				bus.on('player:died', ({ roomId, position }) => play('playerDied', position, UP, 1, { roomId })),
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
				reducedMotion,
				debris: debris.count,
				sparks: sparks.count,
				flash: sparks.flashIntensity,
				scuffs: scuffs.count,
				sfx: { ...sounds },
				...stats,
			}));
		},
		frame(_alpha, realDt) {
			// Real time, so all of this keeps moving through hit-stop.
			shake.update(realDt, shakeMultiplier());
			sparks.update(realDt);
			debris.sync(realDt);
		},
		dispose() {
			for (const off of offs) off();
			debris.dispose();
			sparks.dispose();
			scuffs.dispose();
			ctx.scene.remove(debris.group, sparks.mesh, sparks.light, scuffs.group);
		},
	};
}

const round2 = (n: number) => Math.round(n * 100) / 100;
