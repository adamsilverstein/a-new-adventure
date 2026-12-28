import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel, isAmbusher } from '@core/danger';
import { registerStrings, t } from '@core/strings';
import type { SurpriseKind } from '@core/events';
import type { RoomId } from '@core/types';
import { AMBUSH_WAVES, ROOMS, ambushWave, arrival, cutOff, fitsAmbush, isFirstLook, landInSight, leaving, type Ambusher } from '../world/rooms';
import { CATCH_UP, SURPRISE, catchesUp, hasOwnFight, isRepeat, isTight, mayAmbush, pickSurprise, remember, restedAt, retell, roomsBefore, wording, type SurprisesSlice } from './rules';
import { createStage, type Stage } from './stage';
import { RUNAWAY_STRINGS, createRunaway } from './runaway';
import { TRAVELLER_STRINGS, createTraveller } from './traveller';

/** Ways the ambush's three lines are worded, in turn. */
const WORDINGS = 3;

/** The ambush under way. `wait` counts down to the doors slamming or the next wave, `next`; null while one is being fought. */
interface Ambush {
	roomId: RoomId;
	level: number;
	wave: number;
	wait: number | null;
	next: Ambusher[];
	/** Where the last wave came from, on average. */
	from: { x: number; z: number } | null;
	/** The doors have slammed. Until then it is only a feeling, and an heir who walks out has escaped it. */
	shut: boolean;
	age: number;
	/** The birds have gone up. */
	flown: boolean;
	/** Real seconds since an enemy was near the heir or attacked them. */
	alone: number;
	/** And since water came between the heir and everyone left, or the last bolt over it; when that was last looked at. */
	apart: number;
	looked: number;
}

/**
 * surprises/ (#588): one event in each life that isn't on the map. It is armed after a few rooms and
 * springs in the next one that can hold it, so every heir who goes on meets it wherever they go.
 */
export function createSurprisesSystem(): GameSystem {
	let ctx: GameContext;
	/** The room it may spring in, while the heir is there. */
	let armed: RoomId | null = null;
	/** What springs in it. */
	let kind: 'ambush' | 'runaway' = 'ambush';
	/** Whether the other of the two may come in its stead. */
	let spare = false;
	/** It is those the heir ran past, catching up. */
	let followed = false;
	/** Where whoever stands in this river room was at the last step: enemies/ has cleared them away by the time `room:exited` gets here. */
	let standing: { x: number; z: number }[] = [];
	/** Whose life that was: an heir who dies leaves the room only as the next one's begins. */
	let whose = 0;
	/** That life is over. The steps go on behind the card, already in the next one's name. */
	let over = false;
	let quiet = 0;
	/** Seconds it has waited in this room for clear floor round the heir. */
	let cramped = 0;
	/** Seconds in this room. */
	let stayed = 0;
	let ambush: Ambush | null = null;
	let stage: Stage | null = null;
	/** Seconds left to read about what the heir has just been given. */
	let reading = 0;
	/** Game time since the last frame. */
	let passed = 0;
	/** Cutscenes now running, and the card between two lives. `controllable` stays true through both. */
	const cinematics = new Set<string>();
	let card = false;
	let updateTraveller: (dt: number) => void = () => {};
	let runaway: ReturnType<typeof createRunaway> | null = null;

	function slice(): SurprisesSlice {
		const s = ctx.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null }));
		const { generation } = ctx.kingdom.get();
		if (s.generation !== generation) Object.assign(s, { generation, rooms: 0, done: false, ranPast: [], caught: false, letGo: false });
		return s;
	}

	const stateOf = (roomId: RoomId) => ctx.kingdom.room(roomId).stateId;
	const foes = (roomId: RoomId) => ctx.entities.damageables.all().filter((d) => d.kind === 'enemy' && d.roomId === roomId && d.health > 0);
	/** How many of the ambush still stand, a swarm as one. */
	const ambushers = (roomId: RoomId) => new Set(foes(roomId).filter((d) => isAmbusher(d.id)).map((d) => d.id.split('.')[0])).size;
	/** Whether whoever still stands here is no part of the heir's fight: across water from them, in a river room. */
	const quietEnough = (roomId: RoomId) => {
		const left = foes(roomId);
		return !left.length || (ROOMS[roomId]!.area === 'river' && cutOff(ROOMS[roomId]!, stateOf(roomId), here(), left.map((d) => d.position())));
	};

	/** Whether the heir can't act, so nothing may start or come nearer. */
	const held = () => card || cinematics.size > 0 || !ctx.entities.player?.controllable;
	const fit = () => (ctx.entities.damageables.get('player')?.health ?? 0) >= SURPRISE.hearts;

	const dry = (x: number, z: number) => ctx.entities.dry?.(x, z) ?? true;
	const here = () => ctx.entities.player?.position ?? { x: 0, z: 0 };

	/** A line of the ambush, in this one's wording. */
	const line = (id: string) => wording(slice(), 'ambush', id, WORDINGS);

	function say(id: string, text = line(id)): void {
		const p = ctx.entities.player?.position;
		ctx.bus.emit('bark:show', { id, text: t(text), speaker: null, position: p ? { x: p.x, y: 2.2, z: p.z } : null, durationMs: 2600, channel: 'bark' });
	}

	/** Choose the next wave's places and light the eyes there. */
	function lurk(a: Ambush, wait: number): void {
		const { seed, generation } = ctx.kingdom.get();
		a.wait = wait;
		const view = stage?.view();
		a.next = ambushWave(ROOMS[a.roomId]!, stateOf(a.roomId), a.level, a.wave, here(), seed + generation, view?.eyes, a.from, view?.body);
		stage?.eyes(a.next.map((s) => s.from));
	}

	/** Whether the heir has crossed a gap since the next wave's places were picked, to ground a wave can reach. */
	function strayed(a: Ambush): boolean {
		const room = ROOMS[a.roomId]!;
		return a.next.length > 0 && cutOff(room, stateOf(a.roomId), here(), a.next) && fitsAmbush(room, stateOf(a.roomId), here());
	}

	/** Whether no ambush may come here: the way through is a fight already, or it is the bridge foot, the last rest before Old Tollan, and this heir was let go there or has rested at its fire. */
	const peaceful = (roomId: RoomId) => hasOwnFight(roomId) || (roomId === CATCH_UP && (!!slice().letGo || restedAt(ctx.kingdom.get(), roomId)));

	/** Whether the family may meet this kind here: no ambush where there may be none, not the one they met last, nor one that came in this room a short while ago. */
	const fresh = (event: SurpriseKind, roomId: RoomId) => !(event === 'ambush' && peaceful(roomId)) && slice().last?.event !== event && !isRepeat(slice(), event, roomId, late());
	const late = () => slice().rooms > SURPRISE.late;
	const otherOf = (what: typeof kind) => (what === 'ambush' ? 'runaway' : 'ambush');

	function arm(roomId: RoomId, what: typeof kind): void {
		armed = roomId;
		kind = what;
		spare = fresh(otherOf(what), roomId);
		stage?.ready();
		if (what === 'runaway' || spare) runaway?.ready();
		if (what === 'ambush' || (spare && isTight(roomId, stateOf(roomId)))) ctx.bus.emit('doors:ready', { roomId });
	}

	/**
	 * What would spring now. A runaway instead of an ambush for an heir too hurt to fight, and an ambush instead of a runaway
	 * where one can hardly run, for an heir who isn't.
	 */
	function due(): typeof kind {
		if (followed) return 'ambush';
		const calm = !!armed && peaceful(armed);
		const better = kind === 'ambush' ? !fit() || calm : fit() && !calm && !!armed && isTight(armed, stateOf(armed));
		return better && spare ? otherOf(kind) : kind;
	}

	/** Whether a caster is up and near enough to shoot the heir, from across water too. */
	const underFire = (roomId: RoomId) =>
		foes(roomId).some((d) => d.subkind === 'caster' && d.awake?.() !== false && Math.hypot(d.position().x - here().x, d.position().z - here().z) <= SURPRISE.shot);

	/** Whether a runaway may come out among whoever is left here: they are across water, or nobody has noticed the heir and nobody shoots. */
	function unnoticed(roomId: RoomId): boolean {
		if (underFire(roomId)) return false;
		const left = foes(roomId);
		return quietEnough(roomId) || (stayed >= SURPRISE.among && !ctx.entities.foesAwake && left.every((d) => d.subkind !== 'caster' && d.awake?.() === false));
	}

	/** Whether there was room for it round the heir, and so it has begun; null while that is being worked out. */
	function sprang(roomId: RoomId): boolean | null {
		if (due() === 'runaway') return runaway ? runaway.start(roomId, stateOf(roomId), foes(roomId).map((d) => d.position())) : false;
		if (!quietEnough(roomId) || !fitsAmbush(ROOMS[roomId]!, stateOf(roomId), here())) return false;
		// It waits for them to leave a corner where the HUD hides most of the floor, but no heir holds it off by standing there.
		if (cramped < SURPRISE.patience && !fitsAmbush(ROOMS[roomId]!, stateOf(roomId), here(), stage?.view().body)) {
			cramped += SURPRISE.again;
			return false;
		}
		spring(roomId);
		return true;
	}

	/** The dread: birds go up, the grass leans in, eyes open in the hedge and the edges darken. */
	function spring(roomId: RoomId): void {
		const level = dangerLevel(ctx.kingdom.get());
		// A first look at the river brings the waves a new family gets.
		ambush = { roomId, level: isFirstLook(ROOMS[roomId]!.area, level) ? 0 : level, wave: 0, wait: 0, next: [], from: null, shut: false, age: 0, flown: false, alone: 0, apart: 0, looked: 0 };
		lurk(ambush, SURPRISE.dread);
		stage?.dim(true);
		ctx.bus.emit('surprise:warned', { event: 'ambush', roomId, seconds: SURPRISE.dread });
	}

	function slam(a: Ambush): void {
		const { roomId } = a;
		const s = slice();
		if (followed) s.caught = true;
		// The price of running comes on top of a surprise already had, and doesn't count as the family's last.
		if (!followed || !s.done) remember(s, 'ambush', roomId);
		retell(s, 'ambush');
		// Saved now, so a reload in the middle of it isn't a second one.
		ctx.kingdom.save();
		a.shut = true;
		// The eyes and the birds get their full time, even when the doors slam early.
		const wait = Math.max(0, a.wait ?? 0) + SURPRISE.warning;
		if (strayed(a)) lurk(a, wait);
		else a.wait = wait;
		ctx.bus.emit('doors:shut', { roomId, shut: true, line: line('surprise.ambush.held') });
		ctx.bus.emit('fx:shake', { strength: 0.6, durationMs: 320 });
		ctx.bus.emit('surprise:started', { event: 'ambush', roomId, generation: ctx.kingdom.get().generation });
		// This one has a single wording: it comes once in a life, and says why.
		if (followed) say('surprise.ambush.followed', 'surprise.ambush.followed');
		else say('surprise.ambush.shut');
	}

	function end(won: boolean): void {
		if (!ambush) return;
		const { roomId, shut } = ambush;
		ambush = null;
		if (won) {
			stage?.dim(false);
			stage?.birds('back', here(), ROOMS[roomId]!.size);
		} else stage?.clear();
		if (!shut) return ctx.bus.emit('surprise:called-off', { event: 'ambush', roomId });
		ctx.bus.emit('doors:shut', { roomId, shut: false });
		if (won) {
			ctx.bus.emit('heal:request', { amount: SURPRISE.heal, sourceId: 'surprise:ambush' });
			say('surprise.ambush.open');
		}
		ctx.bus.emit('surprise:ended', { event: 'ambush', roomId, generation: ctx.kingdom.get().generation, won });
	}

	const byDoor = (roomId: RoomId, at: { x: number; z: number }, gap: number) =>
		ROOMS[roomId]!.doors.some((d) => {
			const p = arrival(ROOMS[roomId]!, d);
			return Math.hypot(p.x - at.x, p.z - at.z) < gap;
		});

	/** Whether the heir is at something they could use: a shrine, a chest, a waystone. */
	const busy = (roomId: RoomId, at: { x: number; z: number }) =>
		ctx.entities.interactables.all().some((i) => i.roomId === roomId && i.enabled() && Math.hypot(i.position().x - at.x, i.position().z - at.z) <= i.radius);

	/** Whether it may spring: the room is quiet, and the heir well inside it, not on their way out, doing nothing else and, for an ambush, fit to fight. */
	function ready(roomId: RoomId): boolean {
		const player = ctx.entities.player;
		if (!player || held() || reading > 0 || (due() === 'ambush' && (!fit() || (!followed && peaceful(roomId)))) || !ROOMS[roomId]) return false;
		if (due() === 'runaway' && !unnoticed(roomId)) return false;
		// In the forest anyone left can come over, so there is nothing to work out.
		if (due() === 'ambush' && ROOMS[roomId].area !== 'river' && foes(roomId).length) return false;
		// Those they ran past catch an heir who is making for the other door: that is when they are needed.
		if (followed ? byDoor(roomId, player.position, SURPRISE.caughtGap) : byDoor(roomId, player.position, SURPRISE.startGap) || leaving(ROOMS[roomId], player.position, player.velocity)) return false;
		return !busy(roomId, player.position);
	}

	/** Whether anyone in the room is near enough for a fight. */
	const pressed = (a: Ambush) =>
		foes(a.roomId).some((d) => isAmbusher(d.id) && Math.hypot(d.position().x - here().x, d.position().z - here().z) <= SURPRISE.near);

	/** Whether water lies between the heir and everyone in the wave who is left. */
	const across = (a: Ambush) => {
		const { states } = ROOMS[a.roomId]!;
		// `cutOff` keeps well clear of blocks, so in a ring of mushrooms it would find no way in where a rusher squeezes through.
		if (!(states[stateOf(a.roomId)] ?? states.base).blocks.some((b) => b.kind === 'gap')) return false;
		const left = foes(a.roomId).filter((d) => isAmbusher(d.id));
		return left.length > 0 && cutOff(ROOMS[a.roomId]!, stateOf(a.roomId), here(), left.map((d) => d.position()));
	};

	function step(a: Ambush, dt: number): void {
		// Game time runs slow with the speed setting; being shut in shouldn't last longer for it.
		const real = dt / (ctx.time?.speed || 1);
		a.age += real;
		a.alone = a.wait !== null || pressed(a) ? 0 : a.alone + real;
		if (a.wait !== null) a.apart = 0;
		else {
			a.apart += real;
			// Finding the ground the heir can walk to is slow, so not at every step.
			if (a.age - a.looked >= SURPRISE.again / 2) {
				a.looked = a.age;
				if (!across(a)) a.apart = 0;
			}
		}
		if (a.age >= SURPRISE.limit || a.alone >= SURPRISE.idle || a.apart >= SURPRISE.apart) return end(false);
		if (a.wait === null) {
			const left = ambushers(a.roomId);
			const last = a.wave + 1 >= AMBUSH_WAVES[a.level]!.length;
			// The next wave doesn't wait for the last of this one, except for a family with nothing yet.
			if (left > (a.level > 0 && !last ? 1 : 0)) return;
			a.wave++;
			if (last) return end(true);
			return lurk(a, SURPRISE.between);
		}
		if (held()) return;
		a.wait -= dt;
		// At the same moment for an heir who has already brought the planks down: `slam` added the warning to the wait.
		if (!a.flown && a.wait <= SURPRISE.dread - SURPRISE.hush + (a.shut ? SURPRISE.warning : 0)) {
			a.flown = true;
			stage?.birds('away', here(), ROOMS[a.roomId]!.size);
		}
		const player = ctx.entities.player;
		// Running for a way out brings the planks down in front of them.
		if (!a.shut && !fit()) return end(false);
		if (!a.shut && (a.wait <= 0 || (player && byDoor(a.roomId, player.position, SURPRISE.doorGap)))) return slam(a);
		if (a.wait > 0) return;
		// Hurt since, by a bolt still in the air, say: nobody close to death fights this.
		if (!fit()) return end(false);
		// Which bank they are on is only settled once a dash is over (#782).
		if (player?.dashing) return;
		if (strayed(a)) return lurk(a, SURPRISE.between);
		a.wait = null;
		if (stage) a.next = landInSight(ROOMS[a.roomId]!, stateOf(a.roomId), a.next, here(), stage.view().body);
		const n = a.next.length || 1;
		a.from = { x: a.next.reduce((sum, s) => sum + s.from.x, 0) / n, z: a.next.reduce((sum, s) => sum + s.from.z, 0) / n };
		stage?.eyes([]);
		for (const { from, x, z } of a.next) {
			stage?.burst(from, { x, z });
			ctx.bus.emit('fx:impact', { position: { ...from, y: 0.8 }, strength: 0.4, kind: 'land' });
		}
		// Under reduced motion they come up where they stand, as any enemy does.
		const leaps = !stage?.still;
		ctx.bus.emit('enemy:reinforce', { roomId: a.roomId, spawns: a.next.map(({ id, kind, x, z, count, from }) => ({ id, kind: kind as 'rusher', x, z, ...(count !== undefined && { count }), ...(leaps && { from }) })) });
	}

	/** Too hurt for those they ran past: let off for the rest of this life, or the doors would shut the moment they heal. */
	function letGo(): void {
		armed = null;
		followed = false;
		slice().letGo = true;
		// Saved now, so a reload doesn't bring them back.
		ctx.kingdom.save();
	}

	/** Keep count of the rooms the heir leaves with somebody standing who could have followed them. */
	function leave(roomId: RoomId): void {
		const left = standing;
		standing = [];
		if (ROOMS[roomId]?.area !== 'river' || whose !== ctx.kingdom.get().generation) return;
		const s = slice();
		const others = (s.ranPast ?? []).filter((id) => id !== roomId);
		const could = left.length > 0 && !cutOff(ROOMS[roomId]!, stateOf(roomId), here(), left);
		s.ranPast = could ? [...others, roomId] : others;
	}

	return {
		id: 'surprises',
		init(c) {
			ctx = c;
			// Only where there is a page to show it on.
			if (typeof document !== 'undefined' && c.overlay) stage = createStage(c);
			registerStrings({
				'surprise.ambush.shut': 'The way out slams shut. Something was waiting.',
				'surprise.ambush.shut.2': 'Planks across every door. They lay in wait here.',
				'surprise.ambush.shut.3': 'It was too quiet. Now there is no way out.',
				'surprise.ambush.held': 'Held fast. Not until they are beaten.',
				'surprise.ambush.held.2': 'The planks hold for as long as they stand.',
				'surprise.ambush.held.3': 'No way out yet. Beat them first.',
				'surprise.ambush.followed': 'They followed you here.',
				'surprise.ambush.open': 'Quiet again. The way is open.',
				'surprise.ambush.open.2': 'That was the last of them. The planks are down.',
				'surprise.ambush.open.3': 'Nothing stirs in the hedge now. The way is clear.',
			});
			const traveller = createTraveller(c, slice, (roomId) => foes(roomId).length, held, dry);
			updateTraveller = traveller.update;
			registerStrings(TRAVELLER_STRINGS);
			registerStrings(RUNAWAY_STRINGS);
			const thief = (runaway = createRunaway(c, slice, held, () => stage));
			c.bus.on('room:entered', ({ roomId, stateId }) => {
				traveller.enter(roomId, stateId);
				thief.enter(roomId, stateId);
				armed = null;
				followed = false;
				quiet = stayed = cramped = 0;
				// Whoever walks on has read it.
				reading = 0;
				if (!mayAmbush(roomId, stateId)) return;
				const s = slice();
				if (roomId === CATCH_UP && catchesUp(s, c.kingdom.get().guardians)) {
					followed = true;
					return arm(roomId, 'ambush');
				}
				if (s.done) return;
				const save = c.kingdom.get();
				const owed = !!s.traveller?.helped && s.traveller.repaid === null;
				const next = pickSurprise(save.seed, save.generation, s.last?.event ?? null, s.met, owed);
				if (s.rooms++ < roomsBefore(save.seed, save.generation) || s.last?.roomId === roomId) return;
				const due = next === 'runaway' ? next : 'ambush';
				const other = otherOf(due);
				// The other one, where the family met this one here a short while ago; with neither, the next room.
				const hunt = () => (fresh(due, roomId) ? arm(roomId, due) : fresh(other, roomId) ? arm(roomId, other) : undefined);
				const suits = (what: typeof due) => fresh(what, roomId) && (what === 'ambush' ? fit() : !isTight(roomId, stateId));
				// Where there is no place for the traveller to sit, or one sat here a short while ago, one of the others.
				if (next === 'traveller') return fresh(next, roomId) ? traveller.seek(roomId, stateId, { none: hunt }) : hunt();
				// Too hurt for an ambush, say, and one can hardly run here: somebody by the way asks for neither. So they do of one who has met nothing all this way. Never for the family's first heir.
				const sits = save.generation > 1 && !owed && (late() ? !isRepeat(s, 'traveller', roomId, true) : fresh('traveller', roomId));
				if (!sits || (!late() && (suits(due) || suits(other)))) return hunt();
				traveller.seek(roomId, stateId, { none: hunt });
			});
			c.bus.on('kingdom:reset', () => {
				traveller.leave();
				thief.leave();
			});
			c.bus.on('room:exited', ({ roomId }) => {
				leave(roomId);
				traveller.leave();
				thief.leave();
				armed = null;
				end(false);
			});
			// One big surprise in a life (#588): the river drew back for this heir, so nobody lies in wait.
			c.bus.on('surprise:started', ({ event, roomId, generation }) => {
				(slice().met ??= {})[event] = generation;
				if (event !== 'ebb') return c.kingdom.save();
				armed = null;
				remember(slice(), event, roomId);
				c.kingdom.save();
			});
			c.bus.on('player:died', () => {
				over = true;
				end(false);
				thief.away();
			});
			c.bus.on('cinematic:started', ({ id }) => cinematics.add(id));
			c.bus.on('cinematic:ended', ({ id }) => cinematics.delete(id));
			// One cut short by a death never sends its end.
			c.bus.on('run:started', () => {
				cinematics.clear();
				over = false;
			});
			c.bus.on('generation:started', () => {
				card = !c.options?.skipIntro;
				over = true;
			});
			c.bus.on('intro:finished', () => (card = false));
			// A caster keeps its distance, and is a fight all the same.
			const attacked = () => void (ambush && (ambush.alone = 0));
			c.bus.on('enemy:telegraph', ({ id }) => {
				attacked();
				// Only a bolt crosses water: a lunge from the other bank is no fight.
				if (ambush && ctx.entities.damageables.get(id)?.subkind === 'caster') ambush.apart = 0;
			});
			c.bus.on('player:damaged', () => {
				attacked();
				if (ambush) ambush.apart = 0;
			});
			const read = () => void (reading = SURPRISE.reading);
			c.bus.on('chest:opened', read);
			c.bus.on('item:granted', read);
			c.debug.expose('surprise', () => ({ armed, ambush: ambush && { ...ambush }, stage: stage?.stats() ?? null, here: traveller.stats(), runaway: thief.stats(), kind, ...slice() }));
			/** Sit a traveller down in this room now, for specs. */
			c.debug.action('seatTraveller', (() => {
				const roomId = c.entities.currentRoomId;
				if (roomId) traveller.seek(roomId, stateOf(roomId), { now: true });
			}) as never);
			/** Arm it in this room now, for specs. */
			c.debug.action('armSurprise', ((what: 'ambush' | 'runaway' = 'ambush') => {
				if (c.entities.currentRoomId) arm(c.entities.currentRoomId, what);
			}) as never);
		},
		update(dt) {
			passed += dt;
			stayed += dt;
			updateTraveller(dt);
			runaway?.update(dt);
			reading = Math.max(0, reading - dt);
			const roomId = ctx.entities.currentRoomId;
			if (!over) {
				whose = ctx.kingdom.get().generation;
				standing = roomId && ROOMS[roomId]?.area === 'river' ? foes(roomId).map((d) => d.position()) : [];
			}
			if (ambush) return step(ambush, dt);
			if (!armed) return;
			if (followed) {
				if (over) return;
				if (!fit()) return letGo();
				if (!ready(armed)) return;
				// The doors shut at once, or a runner would be out of the other one; the eyes and the birds still get their full time.
				spring(armed);
				armed = null;
				return slam(ambush!);
			}
			quiet = ready(armed) ? quiet + dt : 0;
			if (quiet < SURPRISE.quiet) return;
			const begun = sprang(armed);
			if (begun) armed = null;
			// Look again in a moment: they may walk off the islet.
			else if (begun === false) quiet = SURPRISE.quiet - SURPRISE.again;
		},
		frame() {
			stage?.frame(passed);
			runaway?.frame(passed);
			passed = 0;
		},
	};
}
