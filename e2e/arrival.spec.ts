import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { gotoGame } from './game';
import { legs, REACH } from './river-bot';

/**
 * How soon a room's enemies are on a heir who walks in and stands to look (#341): for every river and
 * forest room, every state with enemies on the ground, and every door open in that state, the game
 * seconds from walking in to the first wind-up within REACH of the heir and to the first hit. A
 * measurement, not a check: `ARRIVAL=1 npx playwright test e2e/arrival.spec --workers=4` writes
 * one file per room to `ARRIVAL_OUT` (default docs/pr-media/341/arrival).
 */
test.skip(!process.env.ARRIVAL, 'Set ARRIVAL=1 to measure enemy pressure on arrival');

const OUT = process.env.ARRIVAL_OUT ?? 'docs/pr-media/341/arrival';
const SEEDS = [1, 2, 3];
/** Game seconds the heir stands still after walking in. */
const WATCH = 6;

interface Visit {
	state: string;
	door: string;
	seed: number;
	firstTellAt: number | null;
	firstTellKind: string | null;
	firstHitAt: number | null;
}

for (const leg of [...legs('river'), ...legs('forest')]) {
	const room = ROOMS[leg.room]!;
	const states = Object.entries(room.states).filter(([, s]) => (s.spawns ?? []).some((sp) => sp.kind !== 'guardian' && !sp.perch));
	if (!states.length) continue;
	test(`arrival in ${leg.room}`, async ({ page }) => {
		test.setTimeout(300_000);
		const visits: Visit[] = [];
		for (const seed of SEEDS) {
			await gotoGame(page, `/?seed=${seed}&skipIntro=1&fresh=1&renderer=none&kingdom=arrival-${leg.room}-${seed}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
			for (const [stateId, state] of states) {
				for (const door of room.doors) {
					if (state.blockedDoors?.includes(door.id) || !ROOMS[door.to]) continue;
					const r = await page.evaluate(
						({ roomId, stateId, doorId, from, watch, reach }) => {
							// eslint-disable-next-line @typescript-eslint/no-explicit-any
							const g = window.__game as any;
							const dt: number = g.ctx.time.fixedDt;
							g.ctx.time.speed = 0;
							g.do('healPlayer', 9);
							g.ctx.kingdom.room(roomId).stateId = stateId;
							// From the room behind the door, as a heir walking in, so the village's home-exit calm applies only where it should.
							g.do('enterRoom', from);
							// The last visit's first hit left hit-stop pending; frozen steps would count as time here.
							while (g.ctx.time.inHitStop) g.step(1);
							let steps = 0;
							const out = { firstTellAt: null as number | null, firstTellKind: null as string | null, firstHitAt: null as number | null };
							const offs = [
								g.ctx.bus.on('enemy:telegraph', (p: { id: string; position: { x: number; z: number } }) => {
									const at = g.playerPosition as { x: number; z: number };
									if (out.firstTellAt !== null || Math.hypot(p.position.x - at.x, p.position.z - at.z) > reach) return;
									out.firstTellAt = Math.round(steps * dt * 100) / 100;
									out.firstTellKind = (g.enemies as { id: string; kind: string }[]).find((e) => e.id === p.id)?.kind ?? ((g.swarms as { id: string }[]).some((s) => p.id.startsWith(`${s.id}.`) || p.id === s.id) ? 'swarm' : 'unknown');
								}),
								g.ctx.bus.on('player:damaged', () => (out.firstHitAt ??= Math.round(steps * dt * 100) / 100)),
							];
							g.do('enterRoom', roomId, doorId);
							g.move(0, 0);
							while (steps * dt < watch && out.firstHitAt === null) {
								g.step(1);
								steps++;
							}
							for (const off of offs) off();
							g.do('healPlayer', 9);
							return out;
						},
						{ roomId: leg.room, stateId, doorId: door.id, from: door.to, watch: WATCH, reach: REACH },
					);
					visits.push({ state: stateId, door: door.id, seed, ...r });
				}
			}
		}
		mkdirSync(OUT, { recursive: true });
		writeFileSync(`${OUT}/${leg.room}.json`, `${JSON.stringify({ room: leg.room, area: room.area, visits }, null, '\t')}\n`);
	});
}
