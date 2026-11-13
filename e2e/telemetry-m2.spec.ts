import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type Run = {
	generation: number;
	changedRooms: string[];
	changedRoomsEntered: { roomId: string; sawTell: boolean }[];
	tellsSeen: { roomId: string }[];
	magic: { casts: number; castsRefused: number; spellBursts: number; spellKills: number; spellSmashes: number; finds: { itemId: string; source: string }[]; findsBySource: Record<string, number> };
	story: { barks: Record<string, number>; npcTalks: number; storylets: number };
	guardian: { attempts: number; yielded: number; outcomes: { outcome: string }[]; sealBroken: boolean };
	counts: { swarmHits: number; hitsByKind: Record<string, number> };
	rooms: { roomId: string; hitsTaken: number }[];
};
type Export = {
	version: number;
	sessions: { runs: Run[]; gate: Record<string, unknown> }[];
	targets: { id: string; met: boolean | null }[];
};
type Hook = {
	telemetry: Export;
	magic: { cooldownLeftMs: number };
	world: { room: string; doors: { id: string; to: string; tell: string | null }[] } | null;
	ctx: {
		bus: { emit(type: string, payload: unknown): void };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const runs = async (page: Page) => (await game(page, (g) => g.telemetry)).sessions.at(-1)!.runs;
const steps = (page: Page, n: number) => page.evaluate((k) => window.__game!.step(k), n);

async function nextHeir(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction((gen) => window.__game!.generation === gen && window.__game!.currentRoom !== null, generation);
}

test('a scripted three-generation run exports every M2 field', async ({ page }) => {
	test.setTimeout(120_000);
	await bootGame(page, 'telemetry-m2', 'renderer=none');

	// Generation 1: the Ember charm, a cast that smashes pots, one refused press, story and guardian events, a swarm hit.
	await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	await game(page, (g) => {
		g.ctx.entities.player.teleport({ x: -5, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
		for (let i = 0; i < 2; i++) {
			(window.__game as unknown as { press(a: string, d?: boolean): void }).press('cast', true);
			(window.__game as unknown as { step(n: number): void }).step(1);
			(window.__game as unknown as { press(a: string, d?: boolean): void }).press('cast', false);
			(window.__game as unknown as { step(n: number): void }).step(1);
		}
	});
	await page.waitForFunction(() => window.__game!.events.includes('breakable:smashed'));
	await game(page, (g) => {
		const emit = g.ctx.bus.emit.bind(g.ctx.bus);
		emit('bark:show', { id: 'b1', text: 'Mind the pots.', speaker: 'smith', position: null, durationMs: 2000, channel: 'bark' });
		// A talk the player started: Talk pressed on the smith's own prompt.
		emit('player:interact', { position: { x: 0, y: 0, z: 0 }, targetId: 'pot-corridor:npc:smith' });
		emit('npc:talked', { npcId: 'smith', roomId: 'pot-corridor' });
		emit('storylet:fired', { storyletId: 'first-pot', channel: 'bark', roomId: 'pot-corridor' });
		emit('enemy:spawned', { id: 'pot-corridor:swarm-1', kind: 'swarm', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 } });
		emit('player:damaged', { amount: 0.5, hearts: 2.5, maxHearts: 3, sourceId: 'pot-corridor:swarm-1', position: { x: 0, y: 0, z: 0 } });
		emit('guardian:encountered', { guardianId: 'old-stag', roomId: 'guardian-glade', disposition: 'wary', generation: 1 });
		emit('guardian:yielded', { guardianId: 'old-stag', roomId: 'guardian-glade', position: { x: 0, y: 0, z: 0 } });
		emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 1 });
	});
	await steps(page, 2);
	await nextHeir(page, 2);

	// Generation 2: stand at the village door whose tell marks a changed room, then walk in.
	const changed = (await runs(page)).at(-1)!.changedRooms;
	expect(changed.length).toBeGreaterThan(0);
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	const door = await game(page, (g) => g.world!.doors.find((d) => d.tell !== null) ?? null);
	expect(door, `a village door with a tell (changed: ${changed.join(', ')})`).not.toBeNull();
	await page.evaluate((id) => window.__game!.do('enterRoom', 'village', id), door!.id);
	await steps(page, 3);
	// Linger by the door: a door tell only counts as seen first 1.5 s or more before walking in.
	await page.waitForTimeout(2000);
	await page.evaluate((to) => window.__game!.do('enterRoom', to), door!.to);
	await steps(page, 2);
	// Its prize chest (#116): what world/ emits when the heir opens it.
	await page.evaluate((to) => (window.__game as unknown as Hook).ctx.bus.emit('chest:opened', { chestId: 'prize-test', kind: 'normal', roomId: to, position: { x: 0, y: 0, z: 0 } }), door!.to);
	await nextHeir(page, 3);

	// Generation 3: the shrine's gift and the seal.
	await game(page, (g) => {
		g.ctx.bus.emit('chest:opened', { chestId: 'shrine', kind: 'shrine', roomId: 'mushroom-ring', position: { x: 0, y: 0, z: 0 } });
		g.ctx.bus.emit('seal:broken', { sealId: 'forest', roomId: 'seal-stone', generation: 3, heirName: 'x', outcome: 'spared' });
	});
	await steps(page, 2);

	const data = await game(page, (g) => g.telemetry);
	expect(data.version).toBe(3);
	const [g1, g2, g3] = data.sessions.at(-1)!.runs;
	expect(g1).toMatchObject({
		generation: 1,
		magic: { casts: 1, castsRefused: 1, findsBySource: { chest: 1 } },
		story: { npcTalks: 1 },
		guardian: { attempts: 1, yielded: 1, outcomes: [{ outcome: 'spared' }] },
		counts: { swarmHits: 1, hitsByKind: { swarm: 1 } },
	});
	// story/ (#80) fires its own storylets and barks next to the scripted ones.
	expect(g1!.story.storylets).toBeGreaterThanOrEqual(1);
	expect(g1!.story.barks.bark).toBeGreaterThanOrEqual(1);
	expect(g1!.magic.spellBursts).toBeGreaterThan(0);
	expect(g1!.magic.spellSmashes).toBeGreaterThan(0);
	expect(g1!.rooms.find((r) => r.roomId === 'pot-corridor')!.hitsTaken).toBe(1);

	// Standing at that door, the village tell board can be in range too, so other tells may be seen as well.
	expect(g2!.tellsSeen.map((t) => t.roomId)).toContain(door!.to);
	expect(g2).toMatchObject({ generation: 2, changedRoomsEntered: [{ roomId: door!.to, sawTell: true }], prizesInChangedRooms: 1, prizeChests: [{ chestId: 'prize-test', roomId: door!.to, changedThisGeneration: true }] });
	expect(g3).toMatchObject({ generation: 3, magic: { findsBySource: { shrine: 1 } }, guardian: { sealBroken: true } });

	const gate = data.sessions.at(-1)!.gate;
	expect(gate).toMatchObject({ wentToLook: true, runsThatLooked: 1, changedRoomsEnteredAfterTell: 1, prizesOpenedInChangedRooms: 1, runsThatOpenedAPrize: 1, foundPrize: true });
	expect(gate.runsWithChanges).toBeGreaterThanOrEqual(1);
	expect(data.targets.map((t) => t.id).slice(0, 8)).toEqual(['run-length', 'first-run-length', 'deaths-before-guardian', 'bank-rate', 'relic-to-bank', 'forest-hits-first-visit', 'changed-rooms-entered', 'guardian-outcomes']);
});
