import type { GameContext, GameSystem } from '@core/context';
import { lyingRelics, RELIC_RECOVER_RADIUS, type Relic } from '@core/kingdom';
import { lifeOf } from '@core/life';
import { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import { Layer, groups } from '@core/physics';
import type { RoomId, Vec3 } from '@core/types';
import type RAPIER from '@dimforge/rapier3d-compat';
import { ROOMS, type NpcDef } from '../world/rooms';
import { STORYLETS, STORY_STRINGS } from './content';
import { chronicleChanges } from './content/chronicle';
import { buildFacts, lineVars, placeName } from './facts';
import { buildNpcView, npcHeight, npcsFor, type NpcView } from './npcs';
import { heartsInWords, RESUMED_STRINGS } from './resumed';
import { pick, placeholders, type Facts, type FactValue, type FiredRecord, type StoryChannel, type Storylet } from './storylets';

/** How long the chronicle line holds; hud/ may keep it for the whole card. */
export const CHRONICLE_MS = 4000;

/**
 * Moments in the troll's fight that get a line (#282), by what announces them:
 * the first hit or wind-up starts the fight, `troll-stuck` is its club stuck in
 * the deck, `guardian:yielded` its yield. Said once a visit each. tests/troll-lines.test.ts
 * checks each cue is in audio/'s catalogue, so a renamed sound fails a test.
 */
export const FIGHT_CUES: Readonly<Record<string, 'fight' | 'stuck'>> = { 'troll-heave': 'fight', 'troll-grunt': 'fight', 'troll-snort': 'fight', 'troll-stuck': 'stuck' };
/** Where the troll's fight lines show: above its head (guardian/'s talk point is 3 m up). */
const TROLL_LINE_Y = 3.5;

/** Reading time for a bark: a base plus a little per character, within bounds. */
export const barkMs = (text: string): number => Math.min(7000, Math.max(2500, 1500 + 60 * text.length));

/** A guardian's line as it yields stays longer: the player has the choice to read at the same time (#609). */
const YIELD_MS = 8000;

export interface StorySlice {
	fired: Record<string, FiredRecord>;
	/** This generation's chronicle line, so a reload shows the same one instead of firing another. */
	chronicle: { generation: number; storyletId: string } | null;
}

export const newStorySlice = (): StorySlice => ({ fired: {}, chronicle: null });

interface Shown {
	id: string;
	channel: StoryChannel;
	speaker: string | null;
	text: string;
}

/** A witness standing in the current room. */
interface Witness {
	def: NpcDef;
	view: NpcView;
	collider: RAPIER.Collider;
	unregister: () => void;
}

/** How long after the fireside telling a line about the place comes, in seconds. */
const AFTER_TALE_S = 5;

/**
 * story/ (#58, #68): salience storylets and the village witnesses. On each
 * trigger it builds the world-state facts, fires the most specific matching
 * storylet and shows its line through `bark:show`. Fired state lives in the
 * `story` kingdom slice.
 */
export function createStorySystem(storylets: readonly Storylet[] = STORYLETS): GameSystem {
	let ctx: GameContext;
	let slice: StorySlice;
	/** Recent lines, newest last, for tests and the debug hook. */
	const shown: Shown[] = [];
	let witnesses: Witness[] = [];
	let clock = 0;
	/** The line a kneeling guardian is asking its mercy with. */
	let pleading: string | null = null;
	/** The line told last, and its record from before it, for one hud/ puts by rather than shows. */
	let latest: { id: string; before: FiredRecord | null } | null = null;

	/** The fireside telling of the river seal is on screen (generation/, #803). */
	let telling = false;
	/** A place's line that waits until the heir has been home a moment, and the seconds left. */
	let held: { say(): void; seconds: number } | null = null;

	const facts = (extra: Record<string, FactValue> = {}): Facts => ({ ...buildFacts(ctx.kingdom.get(), ROOMS, ctx.run), ...extra });

	function show(s: Storylet, f: Facts, position: Vec3 | null): void {
		const vars = lineVars(f);
		const channel = s.channel === 'chronicle' ? 'chronicle' : 'bark';
		const changes = channel === 'chronicle' ? chronicleChanges(t(s.line), f) : [];
		// What changed can wait for the map: who fell, and where, can't.
		const spare = changes.map((key) => t(key, vars)).join(' ');
		const text = spare ? `${t(s.line, vars)} ${spare}` : t(s.line, vars);
		const speaker = s.speaker ? t(s.speaker) : null;
		ctx.bus.emit('bark:show', {
			id: s.id,
			text,
			speaker,
			position,
			durationMs: channel === 'chronicle' ? CHRONICLE_MS : s.when.moment === 'yield' ? YIELD_MS : barkMs(text),
			channel,
			...(spare && { spare }),
		});
		shown.push({ id: s.id, channel: s.channel, speaker, text });
		if (shown.length > 20) shown.shift();
	}

	/** Count a line as said in this generation. */
	function count(id: string): void {
		const generation = ctx.kingdom.get().generation;
		const rec = (slice.fired[id] ??= { count: 0, lastGeneration: generation });
		rec.count++;
		rec.lastGeneration = generation;
	}

	/** Fire the best storylet on `channel` for the current world plus `extra` facts, among those `only` allows. The caller saves. */
	function tell(
		channel: StoryChannel,
		extra: Record<string, FactValue> = {},
		roomId: RoomId | null = null,
		position: Vec3 | null = null,
		only: (s: Storylet) => boolean = () => true,
	): Storylet | null {
		const save = ctx.kingdom.get();
		const f = facts(extra);
		// Seeded by how many lines have fired, so a reload replays the same draw.
		const fires = Object.values(slice.fired).reduce((sum, r) => sum + r.count, 0);
		const rng = new Rng(save.seed).fork(`story:${save.generation}:${channel}:${fires}`);
		// A line whose placeholder has no fact (say, a death with no room) would show a raw `{name}`: skip it.
		const vars = lineVars(f);
		const sayable = (x: Storylet) => only(x) && placeholders(t(x.line)).every((name) => name in vars);
		const s = pick(storylets, channel, f, slice.fired, save.generation, rng, sayable);
		if (!s) return null;
		latest = { id: s.id, before: slice.fired[s.id] ? { ...slice.fired[s.id]! } : null };
		count(s.id);
		ctx.bus.emit('storylet:fired', { storyletId: s.id, channel, roomId });
		show(s, f, position);
		return s;
	}

	function chronicle(generation: number): void {
		const told = slice.chronicle;
		const again = told?.generation === generation ? storylets.find((s) => s.id === told.storyletId) : undefined;
		if (again) return show(again, facts(), null);
		const s = tell('chronicle');
		slice.chronicle = s ? { generation, storyletId: s.id } : null;
		if (s) ctx.kingdom.save();
	}

	function talk(roomId: RoomId, npc: NpcDef): void {
		ctx.bus.emit('npc:talked', { npcId: npc.id, roomId });
		const position = { x: npc.x, y: npcHeight(npc.role) + 0.5, z: npc.z };
		if (tell('bark', { npc: npc.role, npcId: npc.id, here: roomId }, roomId, position)) ctx.kingdom.save();
	}

	/**
	 * A talker another system owns (guardian/'s troll, #278) announces itself
	 * with `npc:talked`; witnesses are answered in `talk()`. Its interactable
	 * follows the witnesses' id (`<roomId>:npc:<npcId>`) and sits at its head,
	 * so the line shows just above it. The npc fact is its id.
	 */
	function answer(npcId: string, roomId: RoomId): void {
		if (witnesses.some((w) => w.def.id === npcId)) return;
		const at = ctx.entities.interactables.get(`${roomId}:npc:${npcId}`)?.position();
		const position = at ? { x: at.x, y: at.y + 0.5, z: at.z } : null;
		if (tell('bark', { npc: npcId, npcId, here: roomId }, roomId, position)) ctx.kingdom.save();
	}

	/** Fight moments already said this visit, as `<npcId>:<moment>`. */
	const said = new Set<string>();

	/** A line for a moment in the troll's fight, from its fight lines only, so it never falls back to small talk mid-fight. */
	function fightMoment(npcId: string, roomId: RoomId | null, moment: string, at: Vec3, fightBy?: 'swing' | 'step'): Storylet | null {
		const key = `${npcId}:${moment}`;
		if (!roomId || said.has(key)) return null;
		said.add(key);
		const position = { x: at.x, y: TROLL_LINE_Y, z: at.z };
		const line = tell('bark', { npc: npcId, npcId, here: roomId, moment, ...(fightBy ? { fightBy } : {}) }, roomId, position, (s) => s.when.moment !== undefined);
		if (line) ctx.kingdom.save();
		return line;
	}

	function clearWitnesses(): void {
		for (const w of witnesses) {
			w.unregister();
			w.view.dispose();
			ctx.physics.world.removeCollider(w.collider, false);
		}
		witnesses = [];
	}

	function placeWitnesses(roomId: RoomId, stateId: string): void {
		clearWitnesses();
		const physics = ctx.physics;
		for (const def of npcsFor(roomId, stateId)) {
			const view = buildNpcView(def);
			ctx.scene.add(view.object);
			const h = npcHeight(def.role);
			const collider = physics.world.createCollider(
				physics.rapier.ColliderDesc.cylinder(h / 2, 0.35).setTranslation(def.x, h / 2, def.z).setCollisionGroups(groups(Layer.static, 0xffff)),
			);
			const unregister = ctx.entities.interactables.add({
				id: `${roomId}:npc:${def.id}`,
				roomId,
				radius: 1.6,
				prompt: 'prompt.talk',
				position: () => ({ x: def.x, y: 0, z: def.z }),
				enabled: () => true,
				interact: () => talk(roomId, def),
			});
			witnesses.push({ def, view, collider, unregister });
		}
	}

	return {
		id: 'story',
		init(c) {
			ctx = c;
			registerStrings(STORY_STRINGS);
			registerStrings(RESUMED_STRINGS);
			slice = c.kingdom.slice('story', newStorySlice);
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice('story', newStorySlice);
				shown.length = 0;
				telling = false;
				held = null;
			});

			c.bus.on('generation:started', ({ generation }) => chronicle(generation));
			c.bus.on('npc:talked', ({ npcId, roomId }) => answer(npcId, roomId));
			// A line that waits isn't said yet, so a reload or a walk out of the room doesn't use it up (#801).
			c.bus.on('bark:held', ({ id, waits }) => {
				if (!waits) {
					count(id);
					c.kingdom.save();
				} else if (latest?.id === id) {
					if (latest.before) slice.fired[id] = latest.before;
					else delete slice.fired[id];
				}
			});
			c.bus.on('room:exited', () => {
				clearWitnesses();
				said.clear();
				held = null;
			});
			c.bus.on('cinematic:started', ({ id }) => void (id === 'home-telling' && (telling = true)));
			c.bus.on('cinematic:ended', ({ id }) => void (id === 'home-telling' && (telling = false)));
			c.bus.on('enemy:hit', ({ kind, position }) => {
				// A hit before any wind-up: the heir swung first. A wind-up first means they only stepped on (#334).
				if (kind === 'troll') fightMoment('troll', c.entities.currentRoomId, 'fight', position, 'swing');
			});
			c.bus.on('fx:sound', ({ cue, position }) => {
				const moment = FIGHT_CUES[cue];
				if (moment && position) fightMoment('troll', c.entities.currentRoomId, moment, position, moment === 'fight' ? 'step' : undefined);
			});
			c.bus.on('guardian:yielded', ({ guardianId, roomId, position }) => {
				if (guardianId === 'troll') pleading = fightMoment(guardianId, roomId, 'yield', position)?.id ?? null;
			});
			// The choice is made: its plea has nothing left to ask, least of all over its body.
			c.bus.on('guardian:resolved', () => {
				if (pleading) c.bus.emit('bark:hide', { id: pleading });
				pleading = null;
			});
			c.bus.on('room:entered', ({ roomId, stateId, fromRoomId, spawn, resumed }) => {
				placeWitnesses(roomId, stateId);
				if (resumed) {
					// They know the room: only where they are, and how they are. By the family's own door the letter and the house say enough.
					if (c.run.roomsVisited.length > 1) {
						const { hearts } = lifeOf(c.kingdom);
						c.bus.emit('bark:show', { id: 'place.resumed', text: t('story.resumed', { room: placeName(ROOMS, roomId), hearts: heartsInWords(hearts ?? c.run.maxHearts) }), speaker: null, position: null, durationMs: 5000, channel: 'bark' });
					}
					return;
				}
				const save = c.kingdom.get();
				const rec = save.rooms[roomId];
				const extra: Record<string, FactValue> = { here: roomId, hereState: stateId };
				if (fromRoomId) extra.cameFrom = fromRoomId;
				if (rec && rec.stateId !== 'base' && rec.changedInGeneration === save.generation) extra.hereChangedNow = true;
				// A pouch from this generation is the living heir's own, set down by a reload: nobody fell (#417).
				// One the heir lands on is taken up at once, so it gets no line.
				const pouches = lyingRelics(save).filter((r) => r.roomId === roomId);
				const away = (r: Relic) => Math.hypot(r.position.x - spawn.x, r.position.z - spawn.z) > RELIC_RECOVER_RADIUS;
				if (pouches.some((r) => r.generation < save.generation)) extra.relicHere = true;
				else if (pouches.some(away)) extra.pouchHere = true;
				if (save.history.at(-1)?.roomId === roomId) extra.hereIsLastRoom = true;
				if (telling) {
					// The tale's last words come first.
					held = { seconds: AFTER_TALE_S, say: () => void (tell('place', extra, roomId, spawn) && c.kingdom.save()) };
					return;
				}
				// world/ saves right after room:entered, which keeps what fired here.
				if (roomId === 'river-seal' && fromRoomId === 'ruined-bridge' && !save.seals['river-seal']?.broken) {
					// Off his bridge he is out of sight, so his words are a caption. They have the room's line's place.
					const called = Object.entries(slice.fired).some(([id, r]) => id.startsWith('troll.past') && r.lastGeneration === save.generation);
					const past = !called && tell('bark', { ...extra, npc: 'troll', npcId: 'troll', moment: 'past' }, roomId, null, (s) => s.when.moment === 'past');
					if (past) return;
				}
				tell('place', extra, roomId, spawn);
			});

			c.debug.expose('story', () => ({ fired: slice.fired, chronicle: slice.chronicle, shown, witnesses: witnesses.map((w) => w.def) }));
			c.debug.action('storyFacts', (() => facts()) as never);
			c.debug.action('tell', ((channel: StoryChannel, extra?: Record<string, FactValue>) => tell(channel, extra)?.id ?? null) as never);
		},
		update(dt) {
			if (!held || (held.seconds -= dt) > 0) return;
			const { say } = held;
			held = null;
			say();
		},
		frame(_alpha, realDt) {
			clock += realDt;
			for (const w of witnesses) w.view.frame(clock);
		},
		dispose() {
			clearWitnesses();
		},
	};
}
