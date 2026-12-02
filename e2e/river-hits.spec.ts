import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { gotoGame } from './game';
import { arrival, flowField, HEIRS, legs, outward, playRoom, type BotArgs, type BotResult } from './river-bot';

/**
 * Hits per river room on a first visit, Assist off and on (#289, #34 F3), against the M3a
 * difficulty target of 0.8-2 (planning/game-design/15-m3-brief.md). A measurement, not a
 * check: `RIVER_HITS=1 npx playwright test e2e/river-hits.spec --workers=4` plays every river
 * room but the troll's bridge with the scripted heir in river-bot.ts and writes one file per
 * room to docs/pr-media/289/river-hits/. The troll's own targets are simulated in
 * src/systems/guardian/fight.test.ts.
 */
test.skip(!process.env.RIVER_HITS, 'Set RIVER_HITS=1 to measure hits per river room');

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
/** Where the per-room files go; set it to measure a change without overwriting the integration numbers. */
const OUT = process.env.RIVER_HITS_OUT ?? 'docs/pr-media/289/river-hits';
/** Assist as the pause menu offers it: game speed and damage taken. */
const MODES = [
	{ id: 'assist-off', gameSpeed: 1, damageTaken: 1 },
	{ id: 'assist-on', gameSpeed: 0.75, damageTaken: 0.5 },
] as const;
for (const leg of [...legs('river'), ...(process.env.RIVER_HITS === 'forest' ? legs('forest') : [])]) {
	test(`hits in ${leg.room}`, async ({ page }) => {
		test.setTimeout(600_000);
		const room = ROOMS[leg.room]!;
		// river-seal has no way on: the heir walks up to the seal.
		const goal = leg.exit ? arrival(room, leg.exit) : { x: 0, z: -0.6 };
		const field = flowField(room, goal);
		const start = arrival(room, leg.entry);
		const i = Math.floor((start.x + field.width / 2) / field.cell);
		const j = Math.floor((start.z + field.depth / 2) / field.cell);
		expect(field.next[j * field.nx + i], `${leg.room}: a way from ${leg.entry} to ${leg.exit ?? 'the seal'}`).toBeGreaterThanOrEqual(0);
		// The pots, crates and barrels the heir can get to from the door.
		const stops = room.states.base!.props
			.filter((p) => p.kind === 'pot' || p.kind === 'crate' || p.kind === 'barrel')
			.map((p) => ({ id: p.id, x: p.x, z: p.z, field: flowField(room, { x: p.x, z: p.z }) }))
			.filter((stop) => stop.field.next[j * field.nx + i]! >= 0);

		const trials: (BotResult & { mode: string; heir: string; seed: number })[] = [];
		for (const mode of MODES) {
			for (const heir of HEIRS) {
				for (const seed of SEEDS) {
					await gotoGame(page, `/?seed=${seed}&skipIntro=1&fresh=1&renderer=none&kingdom=river-hits-${leg.room}-${mode.id}-${heir.id}-${seed}`);
					await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
					const args: BotArgs = { room: leg.room, entry: leg.entry, from: room.doors.find((d) => d.id === leg.entry)!.to, field, stops, out: leg.exit ? outward(room, leg.exit) : null, seed, gameSpeed: mode.gameSpeed, damageTaken: mode.damageTaken, heir };
					trials.push({ mode: mode.id, heir: heir.id, seed, ...(await page.evaluate(playRoom, args)) });
				}
			}
		}
		mkdirSync(OUT, { recursive: true });
		writeFileSync(`${OUT}/${leg.room}.json`, `${JSON.stringify({ room: leg.room, entry: leg.entry, exit: leg.exit, trials }, null, '\t')}\n`);

		for (const mode of MODES) {
			for (const heir of HEIRS) {
				const set = trials.filter((t) => t.mode === mode.id && t.heir === heir.id);
				const mean = (pick: (t: BotResult) => number) => (set.reduce((sum, t) => sum + pick(t), 0) / set.length).toFixed(2);
				console.log(
					`${leg.room} ${mode.id} ${heir.id}: hits ${mean((t) => t.hits)}, hearts ${mean((t) => t.heartsLost)}, died ${set.filter((t) => t.died).length}/${set.length}, stuck ${set.filter((t) => t.stuck).length}, falls ${mean((t) => t.falls)}, ${mean((t) => t.seconds)} s, first hit in 3 s ${set.filter((t) => t.firstHitAt !== null && t.firstHitAt <= 3).length}/${set.length}`,
				);
			}
		}
		// The bot must get through: a room it mostly can't cross measures the bot, not the room.
		expect(trials.filter((t) => t.stuck).length, 'trials that got stuck').toBeLessThanOrEqual(trials.length / 4);
	});
}
