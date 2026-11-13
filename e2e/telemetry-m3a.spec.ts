import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

// The M3a counters (#288) read from the real troll, toll, deflect, river rooms and the river's turn.

type Fight = { guardianId: string; kneelMs: number | null; end: string | null; moves: { slam: number; stuck: number; lob: number; sweep: number }; blows: number; heartsAtKneel: number | null; maxHearts: number };
type Run = {
	generation: number;
	changedRooms: string[];
	story: { npcTalks: number; talksByNpc: Record<string, number>; npcReplies: number };
	guardian: {
		encounters: { guardianId: string; roomId: string; disposition: string; pouch: number }[];
		outcomes: { outcome: string }[];
		fights: Fight[];
		tolls: { guardianId: string; coins: number }[];
		tollsRefused: { coins: number; pouch: number }[];
		results: Record<string, string>;
	};
	river: {
		route: string[];
		turn: { kind: string; rooms: string[]; roomsEntered: string[] } | null;
		waystoneUses: { from: string; to: string }[];
		deflects: { swatted: number; returned: number; landed: number };
		perchedRooms: number;
	};
	rooms: { roomId: string; hitsTaken: number }[];
};
type Export = {
	version: number;
	sessions: { runs: Run[]; gate: Record<string, unknown> }[];
	river: {
		riverRuns: number;
		troll: { generation: number; result: string | null; pouchAtPost: number; tollPaid: number; fights: Fight[] }[];
		trollResults: Record<string, number>;
		toll: { paid: number; coins: number; refused: number };
		deflects: { swatted: number; returned: number; landed: number; runsWithPerched: number; runsThatDeflected: number };
		routes: Record<string, number>;
		turns: { offered: number; seen: number; byKind: Record<string, number> };
		waystones: { uses: number };
		changedRooms: { runsWithChanges: number; runsThatLooked: number; offered: number; entered: number };
		hitsPerRoom: Record<string, { visits: number; hits: number; firstVisitHits: number | null }>;
	};
	targets: { id: string; value: unknown; met: boolean | null }[];
};
type Hook = GameHook & {
	telemetry: Export;
	guardian: { state: string; x: number; z: number } | null;
	toll: { open: boolean } | null;
	hud: { interact: string | null };
	enemies: { id: string; state: string }[];
	projectiles: { id: string; x: number; z: number; deflected: boolean }[];
	regionEvents: { area: string; kind: string; generation: number; rooms: string[] }[];
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
		bus: { log: { type: string; payload: Record<string, unknown> }[]; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: { update(fn: (s: { waystones: Record<string, unknown> }) => void): void };
	};
};

const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const lastRun = async (page: Page) => (await game(page, (g) => g.telemetry)).sessions.at(-1)!.runs.at(-1)!;

/** Beside the toll post: in its reach, out of the troll's talk reach (troll-memory.spec.ts). */
const AT_POST = { x: -3, y: 0, z: 12.6 };
/** On the south bank east of the post: in the troll's talk reach, off the deck. */
const AT_TALK = { x: 2.5, y: 0, z: 11.9 };

/** Walk into the real ruined-bridge with a pouch. The stand-in answers a `pouch:spend` only if loot/ didn't (as troll-memory.spec.ts). */
async function atBridge(page: Page, kingdom: string, pouch: number): Promise<void> {
	await bootGame(page, kingdom, 'room=bridge-foot&renderer=none');
	await page.evaluate((coins) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = coins;
		g.do('enterRoom', 'ruined-bridge');
		g.ctx.bus.on('pouch:spend', (p) =>
			queueMicrotask(() => {
				if (g.ctx.bus.log.some((e) => (e.type === 'pouch:spent' || e.type === 'pouch:refused') && e.payload.requestId === p.requestId)) return;
				const short = g.ctx.run.pouch < (p.coins as number);
				if (!short) g.ctx.run.pouch -= p.coins as number;
				g.emit(short ? 'pouch:refused' : 'pouch:spent', { ...p, pouch: g.ctx.run.pouch });
			}),
		);
	}, pouch);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
}

async function interactAt(page: Page, at: { x: number; y: number; z: number }): Promise<void> {
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	}, at);
}

async function nextHeir(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction((gen) => window.__game!.generation === gen && window.__game!.currentRoom !== null, generation);
}

test('the toll: a short pouch, a talk the player started, then paying', async ({ page }) => {
	await atBridge(page, 'telemetry-toll', 12);

	// Pay with 12 coins: refused, and the troll answers unasked.
	await interactAt(page, AT_POST);
	await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'pouch:refused'));
	let run = await lastRun(page);
	expect(run.guardian.encounters).toMatchObject([{ guardianId: 'troll', roomId: 'ruined-bridge', disposition: 'wary', pouch: 12 }]);
	expect(run.guardian.tollsRefused).toMatchObject([{ coins: 30, pouch: 12 }]);
	expect(run.story).toMatchObject({ npcTalks: 0, npcReplies: 1 });

	// Its own Talk prompt: the one talk the player started.
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(2);
	}, AT_TALK);
	expect(await game(page, (g) => g.hud.interact)).toContain('Talk');
	await interactAt(page, AT_TALK);
	run = await lastRun(page);
	expect(run.story).toMatchObject({ npcTalks: 1, talksByNpc: { troll: 1 }, npcReplies: 1 });

	// Enough coins now: paid, and its thanks is another reply.
	await game(page, (g) => void (g.ctx.run.pouch = 45));
	await interactAt(page, AT_POST);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	run = await lastRun(page);
	expect(run.guardian.tolls).toMatchObject([{ guardianId: 'troll', coins: 30 }]);
	expect(run.guardian.outcomes).toMatchObject([{ outcome: 'paid' }]);
	expect(run.guardian.fights).toEqual([]);
	expect(run.story).toMatchObject({ npcTalks: 1, npcReplies: 2 });

	// The result is written when the run ends.
	await nextHeir(page, 2);
	const data = await game(page, (g) => g.telemetry);
	expect(data.version).toBe(3);
	expect(data.sessions.at(-1)!.runs[0]!.guardian.results).toEqual({ troll: 'paid' });
	expect(data.river).toMatchObject({ trollResults: { paid: 1 }, toll: { paid: 1, coins: 30, refused: 1 }, troll: [{ generation: 1, result: 'paid', pouchAtPost: 12, tollPaid: 30, fights: [] }] });
	const targets = Object.fromEntries(data.targets.map((t) => [t.id, t]));
	expect(targets['toll-or-fight']).toMatchObject({ value: 1, met: false });
	expect(targets['troll-outcomes']).toMatchObject({ value: 'paid', met: false });
	expect(targets['river-runs-before-troll']).toMatchObject({ value: 0 });
});

test('the fight: timed to the kneel with its slams, then spared by stepping off the deck', async ({ page }) => {
	test.setTimeout(60_000);
	await atBridge(page, 'telemetry-fight', 0);
	// As troll-memory.spec.ts: a big blow whenever its club is stuck or it recovers from a throw.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('setSettings', { damageTaken: 0 });
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z + 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	expect(await game(page, (g) => g.guardian?.state)).toBe('kneel');
	let run = await lastRun(page);
	expect(run.guardian.fights).toHaveLength(1);
	const fight = run.guardian.fights[0]!;
	expect(fight).toMatchObject({ guardianId: 'troll', end: null, heartsAtKneel: 3, maxHearts: 3 });
	expect(fight.kneelMs).toBeGreaterThan(0);
	expect(fight.blows).toBeGreaterThan(0);
	// It only opens up after a slam that missed (or a throw).
	expect(fight.moves.slam + fight.moves.lob).toBeGreaterThan(0);
	expect(fight.moves.stuck).toBeLessThanOrEqual(fight.moves.slam);

	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(2);
	});
	run = await lastRun(page);
	expect(run.guardian.fights.map((f) => f.end)).toEqual(['spared']);
	// The spare line is the troll's own: nobody pressed Talk.
	expect(run.story).toMatchObject({ npcTalks: 0, npcReplies: 1 });
	const data = await game(page, (g) => g.telemetry);
	expect(data.targets.find((t) => t.id === 'troll-fight-length')!.value).not.toBeNull();
});

test('a river family: deflects, routes, hits per room and the river\'s turn', async ({ page }) => {
	test.setTimeout(120_000);
	await bootGame(page, 'telemetry-river', 'renderer=none');

	// Generation 1: the south bank's first crossfire. One bolt swung at early (swatted), one sent back into its caster.
	await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
	const bolts = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
		const casterId = g.do('spawnPerched', 4, 0) as string;
		const waitForBolt = (reach: number) => {
			for (let i = 0; i < 900; i++) {
				const heir = g.playerPosition!;
				const bolt = g.projectiles.find((p) => !p.deflected);
				if (bolt && Math.hypot(bolt.x - heir.x, bolt.z - heir.z) < reach) return bolt;
				g.ctx.entities.player.facing.set(1, 0, 0);
				g.step(1);
			}
			throw new Error('no bolt came');
		};
		// Too early: a swing that reaches the bolt while it is still well short of the heir only swats it.
		const far = waitForBolt(5);
		g.emit('player:attack', { origin: { x: far.x, y: 0.5, z: far.z }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 1, knockback: 0 });
		g.step(1);
		const afterEarly = g.ctx.bus.log.filter((e) => e.type === 'projectile:swatted' || e.type === 'projectile:deflected').map((e) => e.type);
		// On time, with the real swing (as deflect.spec.ts).
		waitForBolt(1.4);
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		for (let i = 0; i < 120 && g.enemies.find((e) => e.id === casterId)?.state !== 'stagger'; i++) g.step(1);
		return { afterEarly, all: g.ctx.bus.log.filter((e) => e.type === 'projectile:swatted' || e.type === 'projectile:deflected').map((e) => e.type) };
	});
	expect(bolts.afterEarly).toEqual(['projectile:swatted']);
	expect(bolts.all).toEqual(['projectile:swatted', 'projectile:deflected']);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('clearEnemies');
		g.do('damagePlayer', 0.5);
		g.step(90);
		g.do('enterRoom', 'heron-island');
		g.step(2);
	});
	let run = await lastRun(page);
	expect(run.river).toMatchObject({ route: ['south-bank', 'islands'], deflects: { swatted: 1, returned: 1, landed: 1 }, perchedRooms: 1, turn: null });

	// The river turns every third handoff after a heir first reaches it: generation 4 here.
	await nextHeir(page, 2);
	await nextHeir(page, 3);
	await page.evaluate(() => window.__game!.do('enterRoom', 'old-ford'));
	await nextHeir(page, 4);
	const turns = await game(page, (g) => g.regionEvents);
	expect(turns).toMatchObject([{ area: 'river', generation: 4 }]);
	run = await lastRun(page);
	expect(run.generation).toBe(4);
	expect(run.river.turn).toEqual({ kind: turns[0]!.kind, rooms: turns[0]!.rooms, roomsEntered: [] });
	for (const roomId of turns[0]!.rooms) expect(run.changedRooms).toContain(roomId);

	// This heir goes to see one of the rooms the river took, by waystone as far as the seal.
	await page.evaluate((roomId) => {
		const g = window.__game as Hook;
		g.ctx.kingdom.update((s) => {
			s.waystones['village-square'] = { lit: true, generation: 1 };
			s.waystones['seal-stone'] = { lit: true, generation: 1 };
		});
		g.do('enterRoom', 'village');
		g.emit('waystone:travel', { from: 'village-square', to: 'seal-stone' });
		g.step(2);
		g.do('enterRoom', roomId);
		g.step(2);
	}, turns[0]!.rooms[0]!);
	await nextHeir(page, 5);

	const data = await game(page, (g) => g.telemetry);
	const [g1, , g3, g4] = data.sessions.at(-1)!.runs;
	expect(g1!.rooms.find((v) => v.roomId === 'reed-shallows')!.hitsTaken).toBe(1);
	expect(g3!.river.route).toEqual(['ford']);
	expect(g4!.river.turn!.roomsEntered).toEqual([turns[0]!.rooms[0]]);
	expect(g4!.river.waystoneUses).toEqual([expect.objectContaining({ from: 'village-square', to: 'seal-stone' })]);
	expect(data.river).toMatchObject({
		riverRuns: 3,
		deflects: { swatted: 1, returned: 1, landed: 1, runsThatDeflected: 1 },
		routes: { 'south-bank': 1, islands: 1, ford: 1 },
		turns: { offered: 1, seen: 1, byKind: { [turns[0]!.kind]: 1 } },
		waystones: { uses: 1 },
		hitsPerRoom: { 'reed-shallows': { hits: 1, firstVisitHits: 1 }, 'heron-island': { hits: 0 } },
	});
	// The half-B counters cover river rooms: the turn's rooms were offered, and one was entered.
	expect(data.river.changedRooms.offered).toBeGreaterThanOrEqual(turns[0]!.rooms.length);
	expect(data.river.changedRooms.entered).toBeGreaterThanOrEqual(1);
	expect(data.sessions.at(-1)!.gate).toMatchObject({ wentToLook: true });
	const targets = Object.fromEntries(data.targets.map((t) => [t.id, t]));
	// The old ford posts perched casters too, and generation 3 sent nothing back there: a miss.
	expect(data.river.deflects.runsWithPerched).toBeGreaterThanOrEqual(2);
	expect(targets['deflects-per-run']).toMatchObject({ met: false });
	expect(targets['river-hits-first-visit']!.value).not.toBeNull();
	expect(targets['river-changed-rooms-entered']!.value).not.toBeNull();
});
