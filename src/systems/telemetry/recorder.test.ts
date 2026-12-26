import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { vec3 } from '@core/types';
import { DASH_GRACE_MS, TELL_LEAD_MS, TELL_LOOK_M, TelemetryRecorder, normalizeRun, type RecorderView, type TellSpot } from './recorder';
import type { RunRecord } from './schema';

function setup(devicePixelRatio?: number) {
	const bus = new EventBus<GameEvents>();
	let now = 1000;
	const state = { pouch: 0, dashing: false, bank: false, moving: false, saved: [] as string[], tells: [] as TellSpot[], hearts: 3, danger: 0, savedTurn: null as { kind: string; rooms: string[] } | null };
	const view: RecorderView = {
		pouch: () => state.pouch,
		dashing: () => state.dashing,
		bankHere: () => state.bank,
		moving: () => state.moving,
		enemyKind: () => undefined,
		changedRooms: () => state.saved,
		tells: () => state.tells,
		doorCount: (roomId) => ({ village: 3, 'woodcutter-camp': 4 })[roomId] ?? 2,
		hearts: () => ({ hearts: state.hearts, max: 3 }),
		route: (roomId) => (({ 'reed-shallows': 'south-bank', 'mill-race': 'south-bank', 'heron-island': 'islands', 'old-ford': 'ford' }) as const)[roomId] ?? null,
		perchedCasters: (roomId, stateId) => (roomId === 'reed-shallows' && stateId === 'base' ? 2 : roomId === 'weir' ? 1 : 0),
		riverTurn: () => state.savedTurn,
		danger: () => state.danger,
	};
	const rec = new TelemetryRecorder(bus, view, { now: () => now, iso: () => new Date(now).toISOString() }, { sessionId: 's1', kingdomId: 'k', seed: 1, devicePixelRatio });
	const advance = (ms: number) => {
		now += ms;
	};
	const startRun = (generation: number, changedRooms: string[] = []) => {
		bus.emit('generation:started', { generation, heirName: `Heir ${generation}`, changedRooms });
		bus.emit('run:started', { runId: `g${generation}`, generation, heirName: `Heir ${generation}` });
		bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: vec3() });
	};
	const die = (roomId = 'village', sourceId = 'pot-corridor:r1', handoffMs = 0) => {
		bus.emit('player:died', { position: vec3(1, 0, 2), roomId, sourceId });
		bus.emit('relic:dropped', { relicId: 'r', roomId, position: vec3(), coins: state.pouch });
		state.pouch = 0;
		advance(handoffMs);
		bus.emit('run:ended', { runId: 'x', cause: 'died', durationMs: 5000 });
	};
	return { bus, rec, state, advance, startRun, die, run: (i: number) => rec.session.runs[i]! };
}

describe('coming home for good (#589)', () => {
	it('records the offer, each answer, the shield, the wait at Continue and the blows it turned', () => {
		const { bus, advance, startRun, run } = setup();
		const look = { seed: 1, age: 'old', params: {} } as unknown as GameEvents['home:fire']['giver'];
		startRun(1);
		advance(4000);
		bus.emit('loot:banked', { amount: 260, bankTotal: 260 });
		bus.emit('home:offered', { generation: 1 });
		bus.emit('home:asked', { generation: 1, coins: 260 });
		bus.emit('home:answered', { generation: 1, stay: false });
		advance(1000);
		bus.emit('home:asked', { generation: 1, coins: 300 });
		bus.emit('loot:banked', { amount: 40, bankTotal: 300 });
		bus.emit('home:answered', { generation: 1, stay: true });
		bus.emit('home:fire', { giver: look, heir: look, tier: 2, seconds: 11, still: false });
		expect(run(0).continued).toBe(false);
		advance(11_000);
		bus.emit('run:ended', { runId: 'x', cause: 'banked', durationMs: 5000 });
		advance(3000);
		bus.emit('run:continue', { generation: 2 });
		expect(run(0)).toMatchObject({ cause: 'banked', death: null, continued: true, deathToContinueMs: 14_000 });
		expect(run(0).home).toEqual({ offeredMs: 4000, asked: 2, wentOn: 1, stayed: { msIntoRun: 5000, coins: 300, tier: 2 }, blowsTurned: 0 });
		startRun(2);
		bus.emit('gift:blocked', { left: 1, position: vec3() });
		expect(run(1).home).toMatchObject({ asked: 0, stayed: null, blowsTurned: 1 });
	});
});

describe('TelemetryRecorder', () => {
	it('records a run: rooms with time in each, death spot, loot carried vs banked', () => {
		const { bus, state, advance, startRun, die, run } = setup();
		startRun(1);
		advance(2000);
		bus.emit('loot:picked', { dropId: 'd', value: 5, pouch: 5, position: vec3() });
		state.pouch = 5;
		bus.emit('loot:banked', { amount: 5, bankTotal: 5 });
		state.pouch = 0;
		bus.emit('loot:picked', { dropId: 'd2', value: 7, pouch: 7, position: vec3() });
		state.pouch = 7;
		bus.emit('room:exited', { roomId: 'village' });
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: 'village', doorId: 'e', spawn: vec3() });
		advance(3000);
		bus.emit('enemy:spawned', { id: 'pot-corridor:r1', kind: 'weak-rusher', roomId: 'pot-corridor', position: vec3() });
		die('pot-corridor', undefined, 2000);

		const r = run(0);
		expect(r.rooms.map((v) => [v.roomId, v.durationMs])).toEqual([
			['village', 2000],
			['pot-corridor', 3000],
		]);
		expect(r.death).toMatchObject({ roomId: 'pot-corridor', position: { x: 1, y: 0, z: 2 }, killer: 'weak-rusher', coinsCarried: 7, msIntoRun: 5000 });
		expect(r.loot).toMatchObject({ picked: 12, banked: 5, bankVisits: 1, carriedAtEnd: 7, lostToRelic: 7 });
		expect(r.cause).toBe('died');
		expect(r.activeMs).toBe(7000);
		expect(r.gameMs).toBe(5000);
		expect(r.endedAt).not.toBeNull();
	});

	it('records a death and a hit whose payload is short of fields (a test emitting by hand), not throwing', () => {
		const { bus, startRun, run } = setup();
		startRun(1);
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: 'village', doorId: 'east', spawn: vec3() });
		type Loose = { emit(type: string, payload: object): void };
		expect(() => (bus as unknown as Loose).emit('player:damaged', { amount: 1, hearts: 0 })).not.toThrow();
		expect(() => (bus as unknown as Loose).emit('player:died', {})).not.toThrow();
		expect(run(0).counts.hitsByKind).toEqual({ unknown: 1 });
		// The room is the one the heir was last seen in.
		expect(run(0).death).toMatchObject({ roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, sourceId: 'unknown', killer: 'unknown' });
		expect(() => bus.emit('run:ended', { runId: 'g1', cause: 'died', durationMs: 1000 })).not.toThrow();
	});

	it('counts smashes, dash-smashes (with grace after the dash), kills and dashes', () => {
		const { bus, state, advance, startRun, run } = setup();
		startRun(1);
		const smash = (kind = 'pot') => bus.emit('breakable:smashed', { id: 'p', kind, roomId: 'village', position: vec3(), direction: vec3(1) });
		smash();
		bus.emit('player:dash', { from: vec3(), direction: vec3(1) });
		smash();
		bus.emit('player:dash-ended', { position: vec3() });
		advance(DASH_GRACE_MS - 50);
		smash('crate');
		advance(500);
		smash();
		state.dashing = true;
		smash();
		bus.emit('enemy:died', { id: 'e', kind: 'rusher', roomId: 'village', position: vec3() });
		const c = run(0).counts;
		expect(c.smashes).toBe(5);
		expect(c.dashSmashes).toBe(3);
		expect(c.smashesByKind).toEqual({ pot: 4, crate: 1 });
		expect(c.dashes).toBe(1);
		expect(c.kills).toBe(1);
		expect(c.killsByKind).toEqual({ rusher: 1 });
		expect(run(0).timeline.filter((e) => e.type === 'dash-smash')).toHaveLength(3);
	});

	it('times the next run against the death and records which changed rooms the heir entered', () => {
		const { bus, state, rec, advance, startRun, die, run } = setup();
		startRun(1);
		advance(1000);
		die();
		advance(2000);
		startRun(2, ['pot-corridor', 'well-yard']);
		advance(3000);
		rec.step(vec3());
		expect(run(1).firstInputMs).toBeNull();
		state.moving = true;
		rec.step(vec3());
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'collapsed', fromRoomId: 'village', doorId: 'e', spawn: vec3() });

		const r2 = run(1);
		expect(r2.sessionRun).toBe(2);
		expect(r2.sincePreviousDeathMs).toBe(2000);
		expect(r2.firstInputMs).toBe(3000);
		expect(r2.sincePreviousDeathToInputMs).toBe(5000);
		expect(r2.changedRooms).toEqual(['pot-corridor', 'well-yard']);
		expect(r2.changedRoomsEntered).toEqual([{ roomId: 'pot-corridor', msIntoRun: 3000, sawTell: false }]);
		expect(r2.rooms[1]).toMatchObject({ roomId: 'pot-corridor', stateId: 'collapsed', changed: true });
		expect(run(0).changedRooms).toEqual([]);
		expect(run(0).continued).toBe(false);
		expect(r2.continued).toBeNull();
	});

	it('records the Continue press against the death that preceded it', () => {
		const { bus, advance, startRun, die, run } = setup();
		startRun(1);
		die();
		advance(4200);
		bus.emit('run:continue', { generation: 2 });
		startRun(2);
		advance(1000);
		bus.emit('run:continue', { generation: 2 });
		expect(run(0)).toMatchObject({ continued: true, deathToContinueMs: 4200 });
		expect(run(1).continued).toBeNull();
	});

	it('times only the generation card as introMs, on the run of the heir it introduces (#214)', () => {
		const { bus, advance, die, run } = setup();
		// Run 1: game:ready announces the generation, then starts the run under the card.
		bus.emit('generation:started', { generation: 1, heirName: 'Heir 1', changedRooms: [] });
		bus.emit('run:started', { runId: 'g1', generation: 1, heirName: 'Heir 1' });
		advance(2000);
		bus.emit('intro:finished', { generation: 1 });
		advance(60_000);
		die();
		// The handoff: the next heir's card, then a long wait at the Continue prompt.
		bus.emit('generation:started', { generation: 2, heirName: 'Heir 2', changedRooms: [] });
		advance(3500);
		bus.emit('intro:finished', { generation: 2 });
		advance(90_000);
		bus.emit('run:continue', { generation: 2 });
		bus.emit('run:started', { runId: 'g2', generation: 2, heirName: 'Heir 2' });
		advance(5000);
		expect(run(0).introMs).toBe(2000);
		expect(run(1).introMs).toBe(3500);
	});

	it('leaves introMs null when skipIntro ends the card as it starts', () => {
		const { bus, run } = setup();
		bus.emit('generation:started', { generation: 1, heirName: 'Heir 1', changedRooms: [] });
		bus.emit('intro:finished', { generation: 1 });
		bus.emit('run:started', { runId: 'g1', generation: 1, heirName: 'Heir 1' });
		expect(run(0).introMs).toBeNull();
	});

	it('excludes pause-menu and hidden-tab time', () => {
		const { bus, rec, advance, startRun, run } = setup();
		startRun(1);
		advance(1000);
		bus.emit('game:paused', {});
		advance(5000);
		rec.pause('hidden');
		bus.emit('game:resumed', {});
		advance(5000);
		rec.resume('hidden');
		advance(1000);
		rec.touch();
		expect(run(0).activeMs).toBe(2000);
		expect(run(0).pausedMs).toBe(10_000);
		expect(rec.session.activeMs).toBe(2000);
	});

	it('records push-on and bank decisions', () => {
		const { bus, state, rec, startRun, run } = setup();
		startRun(1);
		state.bank = true;
		state.pouch = 4;
		bus.emit('room:exited', { roomId: 'village' });
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: 'village', doorId: 'e', spawn: vec3() });
		bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: 'pot-corridor', doorId: 'w', spawn: vec3() });
		rec.step(vec3());
		bus.emit('loot:banked', { amount: 4, bankTotal: 4 });
		expect(run(0).decisions).toMatchObject({ banked: 1, pushedOn: 1, returnedWithCoins: 1 });
	});

	it('records route picks: leaving a fork room by a door other than the way in (#16)', () => {
		const { bus, advance, startRun, run } = setup();
		const walk = (from: string, to: string) => {
			bus.emit('room:exited', { roomId: from });
			bus.emit('room:entered', { roomId: to, stateId: 'base', fromRoomId: from, doorId: 'd', spawn: vec3() });
		};
		startRun(1);
		advance(1000);
		// The village has three doors: the first exit of a run is a pick.
		walk('village', 'pot-corridor');
		// Two doors: no choice to make.
		walk('pot-corridor', 'dash-gap');
		walk('dash-gap', 'woodcutter-camp');
		// Back out the way the heir came in: a retreat, not a pick.
		walk('woodcutter-camp', 'dash-gap');
		walk('dash-gap', 'woodcutter-camp');
		advance(500);
		walk('woodcutter-camp', 'fallen-oak');
		expect(run(0).decisions.routePicks).toBe(2);
		expect(run(0).decisions.routes).toEqual([
			{ roomId: 'village', toRoomId: 'pot-corridor', msIntoRun: 1000 },
			{ roomId: 'woodcutter-camp', toRoomId: 'fallen-oak', msIntoRun: 1500 },
		]);
		expect(run(0).timeline.filter((e) => e.type === 'route').map((e) => e.detail)).toEqual(['pot-corridor', 'fallen-oak']);
	});

	it('does not count leaving a guardian, spared or fled, as a skipped fight (#16)', () => {
		const { bus, startRun, run } = setup();
		const at = vec3();
		const glade = (outcome: 'spared' | null) => {
			bus.emit('room:entered', { roomId: 'guardian-glade', stateId: 'base', fromRoomId: 'stag-approach', doorId: 's', spawn: at });
			bus.emit('guardian:encountered', { guardianId: 'stag', roomId: 'guardian-glade', disposition: 'wary', generation: 1 });
			bus.emit('enemy:spawned', { id: 'guardian-glade:stag', kind: 'stag', roomId: 'guardian-glade', position: at });
			if (outcome) bus.emit('guardian:resolved', { guardianId: 'stag', roomId: 'guardian-glade', outcome, generation: 1 });
			bus.emit('room:exited', { roomId: 'guardian-glade' });
		};
		startRun(1);
		glade('spared');
		glade(null);
		expect(run(0).guardian.outcomes.map((o) => o.outcome)).toEqual(['spared']);
		expect(run(0).decisions.fightsSkipped).toBe(0);
		expect(run(0).decisions.skipped).toEqual([]);
	});

	it('records fights skipped: rooms left with enemies alive, a swarm as one (#16)', () => {
		const { bus, advance, startRun, die, run } = setup();
		const at = vec3();
		startRun(1);
		bus.emit('room:exited', { roomId: 'village' });
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'base', fromRoomId: 'village', doorId: 'e', spawn: at });
		bus.emit('enemy:spawned', { id: 'pot-corridor:r1', kind: 'rusher', roomId: 'pot-corridor', position: at });
		bus.emit('enemy:spawned', { id: 'pot-corridor:sw.0', kind: 'swarm', roomId: 'pot-corridor', position: at });
		bus.emit('enemy:spawned', { id: 'pot-corridor:sw.1', kind: 'swarm', roomId: 'pot-corridor', position: at });
		bus.emit('enemy:died', { id: 'pot-corridor:sw.0', kind: 'swarm', roomId: 'pot-corridor', position: at });
		advance(2000);
		bus.emit('room:exited', { roomId: 'pot-corridor' });
		// Cleared rooms aren't skipped fights.
		bus.emit('room:entered', { roomId: 'dash-gap', stateId: 'base', fromRoomId: 'pot-corridor', doorId: 'w', spawn: at });
		bus.emit('enemy:spawned', { id: 'dash-gap:r1', kind: 'rusher', roomId: 'dash-gap', position: at });
		bus.emit('enemy:died', { id: 'dash-gap:r1', kind: 'rusher', roomId: 'dash-gap', position: at });
		bus.emit('room:exited', { roomId: 'dash-gap' });
		// Dying with enemies around isn't skipping them.
		bus.emit('room:entered', { roomId: 'cracked-wall', stateId: 'base', fromRoomId: 'dash-gap', doorId: 's', spawn: at });
		bus.emit('enemy:spawned', { id: 'cracked-wall:r1', kind: 'rusher', roomId: 'cracked-wall', position: at });
		die('cracked-wall', 'cracked-wall:r1');
		bus.emit('room:exited', { roomId: 'cracked-wall' });
		expect(run(0).decisions.fightsSkipped).toBe(1);
		expect(run(0).decisions.skipped).toEqual([{ roomId: 'pot-corridor', enemiesLeft: 2, msIntoRun: 2000 }]);
	});

	it('marks an open run abandoned when the tab closes', () => {
		const { rec, state, advance, startRun, run } = setup();
		startRun(1);
		state.pouch = 3;
		advance(4000);
		rec.abandon();
		expect(run(0)).toMatchObject({ cause: 'quit', abandoned: true, activeMs: 4000 });
		expect(run(0).loot.carriedAtEnd).toBe(3);
		expect(run(0).rooms[0]?.durationMs).toBe(4000);
	});

	it('tracks distance but ignores teleports', () => {
		const { rec, startRun, run } = setup();
		startRun(1);
		rec.step(vec3(0, 0, 0));
		rec.step(vec3(0.3, 0, 0.4));
		rec.step(vec3(10, 0, 10));
		rec.step(vec3(10, 0, 10.5));
		expect(run(0).distanceM).toBeCloseTo(1);
	});

	it('counts casts, refused casts, spell kills and spell smashes', () => {
		const { bus, rec, startRun, run } = setup();
		startRun(1);
		const press = (fires: boolean, id = 'ember#1') => {
			bus.emit('player:cast', { spellId: 'ember', origin: vec3(), direction: vec3(1) });
			if (fires) bus.emit('spell:cast', { spellId: 'ember', origin: vec3(), direction: vec3(1), cooldownMs: 1200 });
			rec.step(vec3());
			return id;
		};
		const burst = (id: string) => bus.emit('spell:attack', { id, spellId: 'ember', origin: vec3(), direction: vec3(1), radius: 0.6, damage: 2, knockback: 6, burns: true });
		const hit = (attackerId: string, targetId: string) => bus.emit('combat:hit', { attackerId, targetId, team: 'enemy', amount: 2, position: vec3() });

		burst(press(true, 'ember#1'));
		press(false);
		press(false);
		hit('ember#1', 'r:e1');
		bus.emit('enemy:died', { id: 'r:e1', kind: 'rusher', roomId: 'r', position: vec3() });
		hit('ember#1', 'r:pot');
		bus.emit('breakable:smashed', { id: 'r:pot', kind: 'pot', roomId: 'r', position: vec3(), direction: vec3(1) });
		// The sword's kills and smashes are not the spell's.
		hit('player', 'r:e2');
		bus.emit('enemy:died', { id: 'r:e2', kind: 'rusher', roomId: 'r', position: vec3() });
		hit('ember#1', 'r:pot2');
		hit('player', 'r:pot2');
		bus.emit('breakable:smashed', { id: 'r:pot2', kind: 'pot', roomId: 'r', position: vec3(), direction: vec3(1) });

		expect(run(0).magic).toMatchObject({ casts: 1, castsRefused: 2, spellBursts: 1, spellKills: 1, spellSmashes: 1 });
		expect(run(0).counts.kills).toBe(2);
		expect(run(0).timeline.filter((e) => e.type === 'spell-kill')).toHaveLength(1);
	});

	it('records items found by source, with the stack and room', () => {
		const { bus, advance, startRun, run } = setup();
		startRun(1);
		advance(1500);
		bus.emit('item:granted', { itemId: 'founders-gauntlets', source: 'inherited-chest' });
		bus.emit('room:entered', { roomId: 'mushroom-ring', stateId: 'base', fromRoomId: 'village', doorId: null, spawn: vec3() });
		bus.emit('item:granted', { itemId: 'lodestone', source: 'shrine', stack: 2 });
		expect(run(0).magic.finds).toEqual([
			{ itemId: 'founders-gauntlets', source: 'inherited-chest', stack: null, roomId: 'village', msIntoRun: 1500 },
			{ itemId: 'lodestone', source: 'shrine', stack: 2, roomId: 'mushroom-ring', msIntoRun: 1500 },
		]);
		expect(run(0).magic.findsBySource).toEqual({ 'inherited-chest': 1, shrine: 1 });
	});

	it('counts barks by channel, NPC talks and storylets', () => {
		const { bus, startRun, run } = setup();
		startRun(1);
		const bark = (channel: 'bark' | 'chronicle') => bus.emit('bark:show', { id: 'b', text: 't', speaker: null, position: null, durationMs: 2000, channel });
		bark('bark');
		bark('bark');
		bark('chronicle');
		bus.emit('player:interact', { position: vec3(), targetId: 'village:npc:smith' });
		bus.emit('npc:talked', { npcId: 'smith', roomId: 'village' });
		bus.emit('storylet:fired', { storyletId: 's1', channel: 'bark', roomId: 'village' });
		expect(run(0).story).toEqual({ barks: { bark: 2, chronicle: 1 }, npcTalks: 1, talksByNpc: { smith: 1 }, npcReplies: 0, storylets: 1 });
	});

	it('counts a talk only when the player pressed Talk: the troll answering a toll, a spare or its gift is a reply', () => {
		const { bus, rec, startRun, run } = setup();
		startRun(1);
		const talked = () => bus.emit('npc:talked', { npcId: 'troll', roomId: 'ruined-bridge' });
		// Pay pressed on the toll post with a short pouch: the troll answers, but nobody asked it.
		bus.emit('player:interact', { position: vec3(), targetId: 'ruined-bridge:toll-post' });
		talked();
		// The spare and the gift come with no press at all.
		rec.step(vec3());
		talked();
		// Its own Talk prompt.
		bus.emit('player:interact', { position: vec3(), targetId: 'ruined-bridge:npc:troll' });
		talked();
		// One press is one talk: a second line in the same step is the troll's own.
		talked();
		// A press from an earlier step doesn't carry over.
		bus.emit('player:interact', { position: vec3(), targetId: 'ruined-bridge:npc:troll' });
		rec.step(vec3());
		talked();
		expect(run(0).story).toMatchObject({ npcTalks: 1, talksByNpc: { troll: 1 }, npcReplies: 4 });
	});

	it('records guardian attempts, yields, outcomes and the seal', () => {
		const { bus, advance, startRun, run } = setup();
		startRun(1);
		bus.emit('guardian:encountered', { guardianId: 'old-stag', roomId: 'guardian-glade', disposition: 'wary', generation: 1 });
		advance(4000);
		bus.emit('guardian:yielded', { guardianId: 'old-stag', roomId: 'guardian-glade', position: vec3() });
		bus.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 1 });
		bus.emit('seal:broken', { sealId: 'forest', roomId: 'seal-stone', generation: 1, heirName: 'A', outcome: 'spared' });
		expect(run(0).guardian).toEqual({
			attempts: 1,
			encounters: [{ guardianId: 'old-stag', roomId: 'guardian-glade', disposition: 'wary', msIntoRun: 0, pouch: 0 }],
			yielded: 1,
			outcomes: [{ guardianId: 'old-stag', outcome: 'spared', msIntoRun: 4000 }],
			sealBroken: true,
			fights: [],
			tolls: [],
			tollsRefused: [],
			results: {},
		});
	});

	it('counts hits by enemy kind, swarm hits, and hits per room visit', () => {
		const { bus, startRun, run } = setup();
		startRun(1);
		bus.emit('enemy:spawned', { id: 'f:swarm-1', kind: 'swarm', roomId: 'f', position: vec3() });
		bus.emit('enemy:spawned', { id: 'f:r1', kind: 'rusher', roomId: 'f', position: vec3() });
		bus.emit('room:entered', { roomId: 'f', stateId: 'base', fromRoomId: 'village', doorId: null, spawn: vec3() });
		const hurt = (sourceId: string) => bus.emit('player:damaged', { amount: 1, hearts: 2, maxHearts: 3, sourceId, position: vec3() });
		hurt('f:swarm-1');
		hurt('f:swarm-1');
		hurt('f:r1');
		expect(run(0).counts).toMatchObject({ hitsTaken: 3, swarmHits: 2, hitsByKind: { swarm: 2, rusher: 1 } });
		expect(run(0).rooms.map((v) => [v.roomId, v.hitsTaken])).toEqual([
			['village', 0],
			['f', 3],
		]);
	});

	it('counts a swarm as one kill when its last critter dies, and the critters on their own', () => {
		const { bus, startRun, run } = setup();
		startRun(1);
		const ids = [0, 1, 2].map((i) => `hive:swarm-1.${i}`);
		for (const id of [...ids, 'hive:swarm-2.0']) bus.emit('enemy:spawned', { id, kind: 'swarm', roomId: 'hive', position: vec3() });
		const die = (id: string) => bus.emit('enemy:died', { id, kind: 'swarm', roomId: 'hive', position: vec3() });
		die(ids[0]!);
		die(ids[1]!);
		expect(run(0).counts).toMatchObject({ kills: 0, swarmCritterKills: 2 });
		die(ids[2]!);
		expect(run(0).counts).toMatchObject({ kills: 1, killsByKind: { swarm: 1 }, swarmCritterKills: 3 });
		bus.emit('enemy:died', { id: 'hive:r1', kind: 'rusher', roomId: 'hive', position: vec3() });
		die('hive:swarm-2.0');
		expect(run(0).counts).toMatchObject({ kills: 3, killsByKind: { swarm: 2, rusher: 1 }, swarmCritterKills: 4 });
	});

	it('records each tell once when the heir comes within 6 m of it', () => {
		const { rec, state, startRun, run } = setup();
		state.tells = [
			{ roomId: 'pot-corridor', via: 'door', x: 10, z: 0 },
			{ roomId: 'chapel', via: 'board', x: -10, z: 0 },
		];
		startRun(2, ['pot-corridor', 'chapel']);
		rec.step(vec3(10 - TELL_LOOK_M - 0.5, 0, 0));
		expect(run(0).tellsSeen).toEqual([]);
		rec.step(vec3(10 - TELL_LOOK_M + 0.5, 0, 0));
		rec.step(vec3(9, 0, 0));
		expect(run(0).tellsSeen).toEqual([{ roomId: 'pot-corridor', via: 'door', fromRoomId: 'village', msIntoRun: 0 }]);
	});

	it('counts a door tell as seen first only if the heir was near it a while before walking in', () => {
		const { bus, rec, state, advance, startRun, run } = setup();
		state.tells = [
			{ roomId: 'pot-corridor', via: 'door', x: 10, z: 0 },
			{ roomId: 'chapel', via: 'door', x: -10, z: 0 },
			{ roomId: 'cellar', via: 'board', x: 0, z: 8 },
		];
		startRun(2, ['pot-corridor', 'chapel', 'cellar']);
		const enter = (roomId: string) => bus.emit('room:entered', { roomId, stateId: 'changed', fromRoomId: 'village', doorId: null, spawn: vec3() });
		// Straight through: the icon is passed on the way to the door, under a second before entering.
		rec.step(vec3(9, 0, 0));
		advance(TELL_LEAD_MS - 600);
		enter('pot-corridor');
		// Stood by the door a while first.
		bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: 'pot-corridor', doorId: null, spawn: vec3() });
		rec.step(vec3(-9, 0, 0));
		advance(TELL_LEAD_MS);
		enter('chapel');
		// The tell board stands away from the doors: seeing it counts at once.
		bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: 'chapel', doorId: null, spawn: vec3() });
		rec.step(vec3(0, 0, 5));
		enter('cellar');
		expect(run(0).changedRoomsEntered.map((e) => [e.roomId, e.sawTell])).toEqual([
			['pot-corridor', false],
			['chapel', true],
			['cellar', true],
		]);
	});

	it('records prize chests, and counts the ones in rooms changed this generation as detours', () => {
		const { bus, advance, startRun, run } = setup();
		startRun(3, ['fallen-oak']);
		const open = (chestId: string, roomId: string, kind: 'normal' | 'hidden' | 'inherited' = 'normal') =>
			bus.emit('chest:opened', { chestId, kind, roomId, position: vec3() });
		advance(2000);
		open('prize-oak-hollow', 'fallen-oak');
		// A prize left from an earlier generation's change, a plain chest, and the inherited chest.
		open('prize-old-ring', 'mushroom-ring');
		open('ember-chest', 'ember-hollow');
		open('inherited-chest', 'village', 'inherited');
		expect(run(0).prizeChests).toEqual([
			{ chestId: 'prize-oak-hollow', roomId: 'fallen-oak', msIntoRun: 2000, changedThisGeneration: true },
			{ chestId: 'prize-old-ring', roomId: 'mushroom-ring', msIntoRun: 2000, changedThisGeneration: false },
		]);
		expect(run(0).prizesInChangedRooms).toBe(1);
		expect(run(0).counts.chestsOpened).toBe(4);
		expect(run(0).timeline.filter((e) => e.type === 'prize').map((e) => e.detail)).toEqual(['prize-oak-hollow', 'prize-old-ring']);
	});

	it('reads changed rooms from the save when a reload skipped generation:started', () => {
		const { bus, state, run } = setup();
		state.saved = ['pot-corridor'];
		bus.emit('run:started', { runId: 'g2', generation: 2, heirName: 'B' });
		bus.emit('room:entered', { roomId: 'pot-corridor', stateId: 'collapsed', fromRoomId: null, doorId: null, spawn: vec3() });
		expect(run(0).changedRooms).toEqual(['pot-corridor']);
		expect(run(0).changedRoomsEntered).toHaveLength(1);
	});

	it('records the danger level a run started at and rose to (#569)', () => {
		const { bus, state, run, startRun } = setup();
		state.danger = 1;
		startRun(2);
		expect(run(0).danger).toEqual({ start: 1, end: 1 });
		state.danger = 2;
		bus.emit('room:entered', { roomId: 'forest-edge', stateId: 'base', fromRoomId: null, doorId: null, spawn: vec3() });
		expect(run(0).danger).toEqual({ start: 1, end: 2 });
		// A seal broken in the run's last room still counts.
		state.danger = 3;
		bus.emit('run:ended', { cause: 'died', generation: 2, durationMs: 1000 } as never);
		expect(run(0).danger).toEqual({ start: 1, end: 3 });
	});

	it('leaves the danger level unknown on a run recorded before it', () => {
		expect(normalizeRun({ counts: {}, rooms: [] } as unknown as RunRecord).danger).toBeNull();
	});

	it('fills the M2 fields on a run recorded before them', () => {
		const old = { counts: { smashes: 1 }, rooms: [{ roomId: 'village' }], changedRoomsEntered: [{ roomId: 'pot-corridor', msIntoRun: 5 }] } as unknown as RunRecord;
		const run = normalizeRun(old);
		expect(run.counts).toMatchObject({ smashes: 1, swarmHits: 0, hitsByKind: {} });
		expect(run.magic.finds).toEqual([]);
		expect(run.story.barks).toEqual({});
		expect(run.guardian.outcomes).toEqual([]);
		expect(run.tellsSeen).toEqual([]);
		expect(run.prizeChests).toEqual([]);
		expect(run.prizesInChangedRooms).toBe(0);
		expect(run.rooms[0]!.hitsTaken).toBe(0);
		expect(run.changedRoomsEntered[0]!.sawTell).toBe(false);
	});

	describe('M3a: the troll, the toll and the river', () => {
		const TROLL = 'ruined-bridge:troll';
		const enter = (bus: EventBus<GameEvents>, roomId: string, stateId = 'base', fromRoomId: string | null = null) => bus.emit('room:entered', { roomId, stateId, fromRoomId, doorId: null, spawn: vec3() });
		const meet = (bus: EventBus<GameEvents>, disposition: 'wary' | 'friendly' = 'wary') => {
			enter(bus, 'ruined-bridge');
			bus.emit('guardian:encountered', { guardianId: 'troll', roomId: 'ruined-bridge', disposition, generation: 1 });
			bus.emit('enemy:spawned', { id: TROLL, kind: 'troll', roomId: 'ruined-bridge', position: vec3() });
		};
		const cue = (bus: EventBus<GameEvents>, name: string) => bus.emit('fx:sound', { cue: name });
		const hurt = (bus: EventBus<GameEvents>, state: { hearts: number }, amount = 0.5) => {
			state.hearts -= amount;
			bus.emit('player:damaged', { amount, hearts: state.hearts, maxHearts: 3, sourceId: TROLL, position: vec3() });
		};
		const strike = (bus: EventBus<GameEvents>) => bus.emit('combat:hit', { attackerId: 'player', targetId: TROLL, team: 'enemy', amount: 1, position: vec3() });

		it('times a troll fight to the kneel and counts its moves and the ones that landed', () => {
			const { bus, state, advance, startRun, run } = setup();
			startRun(1);
			state.pouch = 12;
			advance(5000);
			meet(bus);
			// Wind-ups before the fight (none can happen, but a stray cue must not count).
			cue(bus, 'troll-slam');
			advance(1000);
			bus.emit('enemy:telegraph', { id: TROLL, position: vec3(), durationMs: 1000 });
			cue(bus, 'troll-heave');
			advance(1000);
			cue(bus, 'troll-slam');
			hurt(bus, state);
			advance(3000);
			cue(bus, 'troll-heave');
			cue(bus, 'troll-slam');
			cue(bus, 'troll-stuck');
			strike(bus);
			strike(bus);
			advance(4000);
			cue(bus, 'troll-grunt');
			hurt(bus, state);
			cue(bus, 'troll-snort');
			advance(21000);
			bus.emit('guardian:yielded', { guardianId: 'troll', roomId: 'ruined-bridge', position: vec3() });
			// Cues after the kneel (its sit, its fall) are not moves.
			cue(bus, 'troll-slam');
			strike(bus);
			bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'slain', generation: 1 });

			expect(run(0).guardian.encounters).toEqual([{ guardianId: 'troll', roomId: 'ruined-bridge', disposition: 'wary', msIntoRun: 5000, pouch: 12 }]);
			expect(run(0).guardian.fights).toEqual([
				{
					guardianId: 'troll',
					roomId: 'ruined-bridge',
					startedMs: 6000,
					kneelMs: 29000,
					end: 'slain',
					moves: { slam: 2, stuck: 1, lob: 1, sweep: 1 },
					landed: { slam: 1, lob: 1, sweep: 0 },
					hitsTaken: 2,
					heartsLost: 1,
					blows: 3,
					heartsAtKneel: 2,
					maxHearts: 3,
				},
			]);
			expect(run(0).timeline.map((e) => e.type)).toContain('fight:started');
		});

		it('starts the fight on the heir\'s first blow too, and never counts a guardian as a skipped fight', () => {
			const { bus, startRun, run } = setup();
			startRun(1);
			meet(bus);
			strike(bus);
			bus.emit('room:exited', { roomId: 'ruined-bridge' });
			expect(run(0).guardian.fights).toMatchObject([{ blows: 1, end: 'fled', kneelMs: null, heartsAtKneel: null }]);
			expect(run(0).decisions.fightsSkipped).toBe(0);
		});

		it('gives each heir one troll result: the outcome, else died in its room, else fled', () => {
			const { bus, startRun, die, run } = setup();
			// Fought and left: fled. Then came back and died to it.
			startRun(1);
			meet(bus);
			strike(bus);
			bus.emit('room:exited', { roomId: 'ruined-bridge' });
			meet(bus);
			strike(bus);
			die('ruined-bridge', TROLL);
			expect(run(0).guardian.fights.map((f) => f.end)).toEqual(['fled', 'died']);
			expect(run(0).guardian.results).toEqual({ troll: 'died' });
			expect(run(0).death?.killer).toBe('troll');

			// Looked at it and walked away to die elsewhere: fled, with no fight.
			startRun(2);
			meet(bus);
			bus.emit('room:exited', { roomId: 'ruined-bridge' });
			enter(bus, 'old-ford');
			die('old-ford', 'old-ford:r1');
			expect(run(1).guardian).toMatchObject({ fights: [], results: { troll: 'fled' } });

			// Paid.
			startRun(3);
			meet(bus);
			bus.emit('guardian:toll', { guardianId: 'troll', roomId: 'ruined-bridge', coins: 30, generation: 3 });
			bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'paid', generation: 3 });
			die('river-seal');
			expect(run(2).guardian).toMatchObject({ tolls: [{ guardianId: 'troll', coins: 30 }], results: { troll: 'paid' }, fights: [] });
		});

		it('keeps a fight spared by walking out of the room as spared, not fled', () => {
			const { bus, startRun, run } = setup();
			startRun(1);
			meet(bus);
			strike(bus);
			bus.emit('guardian:yielded', { guardianId: 'troll', roomId: 'ruined-bridge', position: vec3() });
			bus.emit('room:exited', { roomId: 'ruined-bridge' });
			bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'spared', generation: 1 });
			bus.emit('run:ended', { runId: 'x', cause: 'banked', durationMs: 1 });
			expect(run(0).guardian.fights.map((f) => f.end)).toEqual(['spared']);
			expect(run(0).guardian.results).toEqual({ troll: 'spared' });
		});

		it('leaves a fight open and writes no result when the tab closes mid-fight', () => {
			const { bus, rec, startRun, run } = setup();
			startRun(1);
			meet(bus);
			strike(bus);
			rec.abandon();
			expect(run(0).guardian.fights[0]!.end).toBeNull();
			expect(run(0).guardian.results).toEqual({});
		});

		it('records a pay press the pouch could not cover, and ignores other refusals', () => {
			const { bus, advance, startRun, run } = setup();
			startRun(1);
			advance(700);
			bus.emit('pouch:refused', { requestId: 'toll:ruined-bridge:1:1', coins: 30, reason: 'toll', pouch: 12 });
			bus.emit('pouch:refused', { requestId: 'x', coins: 5, reason: 'shop', pouch: 1 });
			expect(run(0).guardian.tollsRefused).toEqual([{ coins: 30, pouch: 12, msIntoRun: 700 }]);
		});

		it('counts deflects tried, sent back and landed', () => {
			const { bus, startRun, run } = setup();
			startRun(1);
			bus.emit('projectile:swatted', { id: 'c#1', position: vec3() });
			bus.emit('projectile:deflected', { id: 'c#2', position: vec3() });
			bus.emit('projectile:deflected', { id: 'c#3', position: vec3() });
			// One returned bolt can report two bodies; it landed once. The heir's own swing is not a deflect.
			bus.emit('combat:hit', { attackerId: 'deflect:c#2', targetId: 'c', team: 'enemy', amount: 2, position: vec3() });
			bus.emit('combat:hit', { attackerId: 'deflect:c#2', targetId: 'd', team: 'enemy', amount: 2, position: vec3() });
			bus.emit('combat:hit', { attackerId: 'player', targetId: 'c', team: 'enemy', amount: 1, position: vec3() });
			expect(run(0).river.deflects).toEqual({ swatted: 1, returned: 2, landed: 1 });
		});

		it('records the route, rooms with perched casters, and waystone trips', () => {
			const { bus, advance, startRun, run } = setup();
			startRun(1);
			expect(run(0).river).toEqual({ route: [], turn: null, waystonesLit: [], waystoneUses: [], deflects: { swatted: 0, returned: 0, landed: 0 }, perchedRooms: 0, firstPerchedMs: null });
			advance(1000);
			enter(bus, 'willow-gate');
			enter(bus, 'heron-island');
			advance(1000);
			enter(bus, 'weir');
			enter(bus, 'reed-shallows', 'flooded');
			enter(bus, 'weir');
			enter(bus, 'reed-shallows');
			enter(bus, 'mill-race');
			enter(bus, 'old-ford');
			bus.emit('waystone:lit', { waystoneId: 'ws-river', roomId: 'river-seal', generation: 1 });
			advance(500);
			bus.emit('waystone:travel', { from: 'ws-river', to: 'ws-village' });
			expect(run(0).river).toMatchObject({
				route: ['islands', 'south-bank', 'ford'],
				perchedRooms: 2,
				firstPerchedMs: 2000,
				waystonesLit: ['ws-river'],
				waystoneUses: [{ from: 'ws-river', to: 'ws-village', msIntoRun: 2500 }],
			});
		});

		it('does not give a waystone lit between heirs to the heir who just died', () => {
			const { bus, startRun, die, run } = setup();
			startRun(1);
			die();
			bus.emit('waystone:lit', { waystoneId: 'ws-river', roomId: 'river-seal', generation: 2 });
			expect(run(0).river.waystonesLit).toEqual([]);
		});

		it('gives the river\'s turn to the heir it was announced for, and notes which of its rooms they entered', () => {
			const { bus, state, startRun, die, run } = setup();
			startRun(1);
			die();
			bus.emit('generation:started', { generation: 2, heirName: 'Heir 2', changedRooms: ['weir', 'chapel'] });
			bus.emit('region:event', { area: 'river', kind: 'flood', generation: 2, rooms: ['weir', 'mill-race'] });
			bus.emit('run:started', { runId: 'g2', generation: 2, heirName: 'Heir 2' });
			enter(bus, 'weir', 'flooded');
			enter(bus, 'weir', 'flooded');
			enter(bus, 'chapel', 'burnt');
			expect(run(0).river.turn).toBeNull();
			expect(run(1).river.turn).toEqual({ kind: 'flood', rooms: ['weir', 'mill-race'], roomsEntered: ['weir'] });
			expect(run(1).timeline.map((e) => e.type)).toContain('river:turn');
			die();

			// A quiet handoff, then a reload mid-generation: the save still says how the river turned.
			startRun(3);
			expect(run(2).river.turn).toBeNull();
			state.savedTurn = { kind: 'silt', rooms: ['old-ford'] };
			bus.emit('run:started', { runId: 'g3b', generation: 3, heirName: 'Heir 3' });
			expect(run(3).river.turn).toEqual({ kind: 'silt', rooms: ['old-ford'], roomsEntered: [] });
		});

		it('counts changed river rooms entered after a tell like any other room', () => {
			const { bus, rec, state, advance, startRun, run } = setup();
			startRun(2, ['weir']);
			enter(bus, 'heron-island');
			state.tells = [{ roomId: 'weir', via: 'door', x: 0, z: 0 }];
			rec.step(vec3(1, 0, 1));
			advance(TELL_LEAD_MS);
			enter(bus, 'weir', 'flooded', 'heron-island');
			expect(run(0).changedRoomsEntered).toEqual([{ roomId: 'weir', msIntoRun: TELL_LEAD_MS, sawTell: true }]);
		});
	});

	it('fills the M3a fields of a version 2 run', () => {
		const old = {
			counts: {},
			story: { barks: {}, npcTalks: 2, storylets: 1 },
			guardian: { attempts: 1, encounters: [{ guardianId: 'old-stag', disposition: 'wary', msIntoRun: 5 }], yielded: 0, outcomes: [], sealBroken: false },
			decisions: {},
			rooms: [],
		} as unknown as RunRecord;
		const r = normalizeRun(old);
		expect(r.story).toEqual({ barks: {}, npcTalks: 2, talksByNpc: {}, npcReplies: 0, storylets: 1 });
		expect(r.guardian).toMatchObject({ encounters: [{ guardianId: 'old-stag', roomId: null, pouch: null }], fights: [], tolls: [], tollsRefused: [], results: {} });
		expect(r.river).toMatchObject({ route: [], turn: null, deflects: { swatted: 0, returned: 0, landed: 0 } });
	});
});

describe('the quality step (#460)', () => {
	it('starts every session at full quality for its screen', () => {
		expect(setup(3).rec.session.quality).toEqual({ devicePixelRatio: 3, level: 0, pixelRatio: 2, shadows: true, changes: [] });
		expect(setup().rec.session.quality).toMatchObject({ devicePixelRatio: 1, pixelRatio: 1 });
	});

	it('records each change with its frame time and run, and the level the session is left at', () => {
		const t = setup(3);
		t.advance(5000);
		// Before any run: a phone stepping down during the first card.
		t.bus.emit('quality:changed', { level: 1, pixelRatio: 1.5, shadows: true, frameMs: 24.36 });
		t.startRun(1);
		t.advance(20_000);
		t.bus.emit('quality:changed', { level: 3, pixelRatio: 1, shadows: false, frameMs: 33.3 });
		// Pinned by hand: no frame time.
		t.bus.emit('quality:changed', { level: 2, pixelRatio: 1, shadows: true, frameMs: null });
		const q = t.rec.session.quality!;
		expect(q.changes).toEqual([
			{ msIntoSession: 5000, sessionRun: null, level: 1, pixelRatio: 1.5, shadows: true, frameMs: 24.4 },
			{ msIntoSession: 25_000, sessionRun: 1, level: 3, pixelRatio: 1, shadows: false, frameMs: 33.3 },
			{ msIntoSession: 25_000, sessionRun: 1, level: 2, pixelRatio: 1, shadows: true, frameMs: null },
		]);
		expect(q).toMatchObject({ level: 2, pixelRatio: 1, shadows: true });
		expect(t.rec.dirty).toBe(true);
	});

	it('counts only active time, so a paused menu does not push a change later', () => {
		const t = setup(2);
		t.advance(1000);
		t.rec.pause('menu');
		t.advance(60_000);
		t.rec.resume('menu');
		t.bus.emit('quality:changed', { level: 1, pixelRatio: 1.5, shadows: true, frameMs: 21 });
		expect(t.rec.session.quality!.changes[0]!.msIntoSession).toBe(1000);
	});
});

describe('the music failing to load (#485)', () => {
	it('records each failure, so a session that went on without music shows in the export', () => {
		const t = setup();
		expect(t.rec.session.musicFailures).toEqual([]);
		t.advance(3000);
		t.bus.emit('audio:music-failed', { attempt: 1, final: false, message: 'Failed to fetch dynamically imported module' });
		t.advance(9000);
		t.bus.emit('audio:music-failed', { attempt: 3, final: true, message: 'x'.repeat(500) });
		const f = t.rec.session.musicFailures!;
		expect(f[0]).toEqual({ msIntoSession: 3000, attempt: 1, final: false, message: 'Failed to fetch dynamically imported module' });
		expect(f[1]).toMatchObject({ msIntoSession: 12_000, attempt: 3, final: true });
		// A long message is cut, so one bad error can't swell the save.
		expect(f[1]!.message).toHaveLength(200);
		expect(t.rec.dirty).toBe(true);
	});
});
