import { graveGeometry, sackGeometry } from '@art/loot';
import { villagerMaterial, villagerModel } from '@art/villagers/index';
import { Group, Mesh } from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameContext } from '@core/context';
import { Layer, groups } from '@core/physics';
import { t } from '@core/strings';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS, START_ROOM, stayedSpot } from '../world/rooms';
import type { Spot } from '../world/rooms/danger';
import { remember, retell, wording, type SurprisesSlice, type TravellerRecord } from './rules';
import { clearOf, searchRest, searchSeat } from './seat';
import { atOnce, type Steps } from './steps';

export const TRAVELLER = {
	/** Hearts it costs. The heir always keeps at least one. */
	price: 1,
	/** Metres the prompt reaches, they call from, the cairn is read from, and the purse is handed over from. */
	reach: 1.7,
	call: 7,
	read: 2.6,
	greet: 2.8,
	/** Seconds the room has been clear and Use and Attack let go of, before the prompt shows: a press meant for the fight buys nothing. */
	still: 0.7,
	/** Milliseconds of looking for their place in one step, before the last piece of it: done while the picture is still dark after the door, and never a frame's worth. */
	look: 2,
	/** Seconds on the heir's knees, and into that when the traveller gets up. */
	kneel: 1.9,
	rise: 1.2,
	/** Turned this far from the camera, radians, so their legs show as legs. */
	sprawl: 1,
	/** The camera on the two of them: looking down far enough that the sky behind the trees stays out of the picture, whatever the room. */
	close: { distance: 6.4, pitchDeg: 36 },
	/** Coins in the purse. */
	purse: 40,
	/** Where they wait in the village square: off the doorstep the next heir starts on, on the way to everything, and clear of the family's coin signs. */
	home: { x: -9.2, z: 0.3, facing: 0.7 },
} as const;

export const TRAVELLER_STRINGS: Record<string, string> = {
	'story.npc.traveller': 'A traveller',
	'prompt.give-heart': 'Give 1 heart',
	'traveller.call': 'Is somebody there? I cannot get up on my own.',
	'traveller.call.2': 'Please, over here. My leg will not carry me.',
	'traveller.weak': 'You are worse hurt than I am. Go on, and mind yourself.',
	'traveller.thanks': 'Bless you. I can walk now, and I will not forget it.',
	'traveller.purse': '{name} stopped for me when I could not stand. This is for you.',
	'traveller.cairn': 'A traveller rests here. Whoever stopped came too late.',
};

interface Here {
	roomId: RoomId;
	kind: 'hurt' | 'home' | 'cairn';
	at: Spot;
	object: Group | null;
	body: Mesh | null;
	remove: (() => void)[];
	/** The call, the cairn's line or the purse has been given this visit. */
	said: boolean;
	/** Seconds until they get up; null unless the heir is helping them now. */
	rising: number | null;
}

/** The wounded traveller (#588): sat by the way in one life, and thanking the family, or under a cairn, in the next. */
export function createTraveller(ctx: GameContext, slice: () => SurprisesSlice, foes: (roomId: RoomId) => number, held: () => boolean, dry: (x: number, z: number) => boolean) {
	let here: Here | null = null;
	/** Looking for where they are in this room, a little in each step, and what to do once that is known. */
	let search: { steps: Steps<Spot | null>; found: (at: Spot | null) => void } | null = null;
	/** Seconds the room has been still. */
	let still = 0;
	let asks = 0;
	/** The ancestor's letter, or the line after it, is still being read. */
	let reading = false;
	ctx.bus.on('doorstep:stage', ({ stage }) => void (reading = stage === 'letter' || stage === 'line'));

	const record = (): TravellerRecord | null => slice().traveller ?? null;
	const generation = () => ctx.kingdom.get().generation;

	function say(key: string, at: Spot, height: number, durationMs: number, own = true, params: Record<string, string> = {}): void {
		ctx.bus.emit('bark:show', { id: key, text: t(key === 'traveller.call' ? wording(slice(), 'traveller', key, 2) : key, params), speaker: own ? t('story.npc.traveller') : null, position: { x: at.x, y: height, z: at.z }, durationMs, channel: 'bark', bothInSight: true });
	}

	function build(roomId: RoomId, kind: Here['kind'], at: Spot, facing: number): Here {
		const h: Here = { roomId, kind, at, object: null, body: null, remove: [], said: false, rising: null };
		if (ctx.scene) {
			const object = new Group();
			object.name = `traveller:${kind}`;
			object.position.set(at.x, 0, at.z);
			object.rotation.y = facing;
			const mesh = (geometry: Mesh['geometry']) => {
				const m = new Mesh(geometry, villagerMaterial());
				m.castShadow = m.receiveShadow = true;
				m.userData.noCutaway = true;
				object.add(m);
				return m;
			};
			if (kind === 'cairn') h.remove.push(own(mesh(graveGeometry())));
			else h.body = mesh(villagerModel(kind === 'hurt' ? 'traveller-hurt' : 'traveller'));
			if (kind === 'hurt') {
				// Their sack, dropped beside them.
				const sack = mesh(sackGeometry(0.24));
				sack.position.set(-0.6, 0.17, 0.3);
				sack.rotation.set(1.2, 0, 0.5);
				h.remove.push(own(sack));
			}
			ctx.scene.add(object);
			h.object = object;
			h.remove.push(() => object.removeFromParent());
		}
		const physics = ctx.physics;
		if (physics) {
			const collider: RAPIER.Collider = physics.world.createCollider(physics.rapier.ColliderDesc.cylinder(0.6, 0.42).setTranslation(at.x, 0.6, at.z).setCollisionGroups(groups(Layer.static, 0xffff)));
			h.remove.push(() => physics.world.removeCollider(collider, false));
		}
		return h;
	}

	/** Geometry of this mesh alone, gone with it. */
	const own = (mesh: Mesh) => () => mesh.geometry.dispose();

	function leave(): void {
		search = null;
		here?.remove.forEach((off) => off());
		here = null;
		still = 0;
	}

	/** They sit in the room the heir has just walked into: this life's surprise. */
	function meet(roomId: RoomId, stateId: RoomStateId, at: Spot): void {
		const s = slice();
		remember(s, 'traveller', roomId);
		retell(s, 'traveller');
		s.traveller = { generation: generation(), heir: ctx.kingdom.get().heir.name, roomId, x: at.x, z: at.z, helped: false, repaid: null, mourned: false, rest: { stateId, at: { x: at.x, z: at.z } } };
		ctx.kingdom.save();
		ctx.bus.emit('surprise:started', { event: 'traveller', roomId, generation: generation() });
	}

	function enter(roomId: RoomId, stateId: RoomStateId): void {
		leave();
		const r = record();
		if (!r) return;
		const now = generation();
		if (roomId === START_ROOM) {
			// The next heir finds them there, and any later one if that one never came by. They stay for the rest of the life they paid in.
			if (r.helped && r.generation < now && (r.repaid === null || r.repaid === now)) {
				here = build(roomId, 'home', TRAVELLER.home, TRAVELLER.home.facing);
				here.said = r.repaid !== null;
			}
			return;
		}
		if (r.roomId !== roomId || r.helped) return;
		const room = ROOMS[roomId];
		if (!room) return;
		const save = ctx.kingdom.get();
		// An ambusher may have come to stay by them since (#715): then they are looked for again, clear of it.
		const thief = stayedSpot(room, stateId, save, save.seed);
		if (r.rest?.stateId === stateId && (!r.rest.at || clearOf(r.rest.at, thief))) return settle(r, roomId, r.rest.at);
		const found = (at: Spot | null) => {
			r.rest = { stateId, at };
			settle(r, roomId, at);
		};
		// The room may have flooded or grown over since: then it is the nearest good ground.
		search = { steps: searchRest(room, stateId, r, save.seed, dry, thief), found };
	}

	function settle(r: TravellerRecord, roomId: RoomId, at: Spot | null): void {
		if (!at) return;
		if (r.generation < generation()) {
			here = build(roomId, 'cairn', at, 0);
			here.said = r.mourned;
			return;
		}
		here = build(roomId, 'hurt', at, TRAVELLER.sprawl);
		here.remove.push(
			ctx.entities.interactables.add({
				id: `${roomId}:traveller`,
				roomId,
				position: () => ({ x: at.x, y: 0.9, z: at.z }),
				radius: TRAVELLER.reach,
				prompt: 'prompt.give-heart',
				labelled: true,
				enabled: () => !!here && here.kind === 'hurt' && here.rising === null && !r.helped && still >= TRAVELLER.still && !held(),
				interact: () => ask(r, at),
			}),
		);
	}

	/** This life's surprise, if there is a place for them to sit here. Otherwise they are in the next room that has one, and `none` is called. `now` looks for it all at once. */
	function seek(roomId: RoomId, stateId: RoomStateId, { now = false, none }: { now?: boolean; none?: () => void } = {}): void {
		const room = ROOMS[roomId];
		if (!room) return;
		const save = ctx.kingdom.get();
		const steps = searchSeat(room, stateId, save.seed, dry, stayedSpot(room, stateId, save, save.seed));
		const found = (at: Spot | null) => {
			if (!at) return none?.();
			meet(roomId, stateId, at);
			enter(roomId, stateId);
		};
		if (now) found(atOnce(steps));
		else search = { steps, found };
	}

	function ask(r: TravellerRecord, at: Spot): void {
		if (!here || r.helped || here.rising !== null) return;
		const to = `traveller:${++asks}`;
		let given = false;
		const off = ctx.bus.on('hearts:given', (e) => void (given ||= e.to === to));
		ctx.bus.emit('hearts:give', { hearts: TRAVELLER.price, to });
		off();
		if (!given) return say('traveller.weak', at, 1.7, 3200);
		r.helped = true;
		// Nobody calls for help over their own thanks.
		for (const id of ['traveller.call', 'traveller.weak']) ctx.bus.emit('bark:hide', { id });
		// The name of whoever is asked after in the village: this heir's, even if they fall in the next room.
		r.heir = ctx.kingdom.get().heir.name;
		ctx.kingdom.save();
		here.rising = TRAVELLER.rise;
		here.said = true;
		const player = ctx.entities.player;
		// Knees and boots as well: a bush between them and the camera hid both to the waist.
		const low = [at, ...(player ? [player.position] : [])].map(({ x, z }) => ({ x, y: 0.25, z }));
		if (player) player.facing.set(at.x - player.position.x, 0, at.z - player.position.z).normalize();
		ctx.bus.emit('cinematic:request', { id: 'traveller:kneel', focus: { x: at.x, y: 0.8, z: at.z }, distance: TRAVELLER.close.distance, pitchDeg: TRAVELLER.close.pitchDeg, sight: low, pushMs: 500, holdMs: TRAVELLER.kneel * 1000 - 500 });
		ctx.bus.emit('fx:sound', { cue: 'heal', position: { x: at.x, y: 0.8, z: at.z } });
	}

	const near = (at: Spot, d: number) => {
		const p = ctx.entities.player?.position;
		return !!p && Math.hypot(p.x - at.x, p.z - at.z) <= d;
	};

	function update(dt: number): void {
		if (search) {
			const { steps, found } = search;
			const from = performance.now();
			let next = steps.next();
			while (!next.done && performance.now() - from < TRAVELLER.look) next = steps.next();
			const { done, value } = next;
			if (!done) return;
			search = null;
			found(value);
		}
		if (!here) return;
		const h = here;
		const r = record();
		if (!r) return leave();
		if (h.rising !== null && h.rising > 0) {
			h.rising -= dt;
			if (h.rising > 0) return;
			if (h.body) h.body.geometry = villagerModel('traveller');
			say('traveller.thanks', h.at, 2.2, 4200);
			ctx.bus.emit('surprise:ended', { event: 'traveller', roomId: h.roomId, generation: generation(), won: true });
			return;
		}
		const busy = foes(h.roomId) > 0 || ctx.input?.held('interact') || ctx.input?.held('attack');
		still = busy ? 0 : still + dt;
		if (h.said || held() || still < TRAVELLER.still) return;
		if (h.kind === 'hurt') {
			if (!near(h.at, TRAVELLER.call)) return;
			h.said = true;
			return say('traveller.call', h.at, 1.7, 3600);
		}
		if (h.kind === 'cairn') {
			if (!near(h.at, TRAVELLER.read)) return;
			h.said = r.mourned = true;
			ctx.kingdom.save();
			return say('traveller.cairn', h.at, 1.6, 3600, false);
		}
		if (reading || !near(h.at, TRAVELLER.greet)) return;
		h.said = true;
		r.repaid = generation();
		say('traveller.purse', h.at, 2.2, 5000, true, { name: r.heir });
		ctx.bus.emit('loot:give', { value: TRAVELLER.purse, position: { x: h.at.x, y: 1.1, z: h.at.z }, sourceId: 'surprise:traveller' });
		// With the coins counted in: a reload now can't find the promise kept and the purse gone.
		ctx.kingdom.save();
	}

	return {
		seek,
		enter,
		leave,
		update,
		stats: () => here && { kind: here.kind, at: { x: here.at.x, z: here.at.z }, said: here.said, rising: here.rising, still },
	};
}
