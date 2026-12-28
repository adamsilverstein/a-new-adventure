import { mkdirSync, writeFileSync } from 'node:fs';
import { DANGER, dangerLevel } from '../src/core/danger';
import { newKingdom } from '../src/core/kingdom';
import { ROOMS } from '../src/systems/world/rooms';
import { gotoGame, test } from './game';
import { arrival, DODGER, FAMILIES, flowField, HEIRS, learned, leaver, legs, MASHER, missed, outward, playRoom, SLOW_HEIR, type BotArgs, type BotResult, type Family, type Heir } from './river-bot';

/**
 * Hits per room for a fresh, a middle and a strong family, as authored and with rising danger
 * (#569), Assist off. A measurement, not a check:
 * `DANGER_HITS=1 npx playwright test e2e/danger-hits.spec.ts --workers=1` writes one file per room.
 * Same heir and rooms as river-hits.spec.ts, plus a slow beginner. DANGER_HITS_ROOMS, DANGER_HITS_FAMILIES and DANGER_HITS_PAIRS narrow it, and DANGER_HITS_GROWN=1
 * skips the rooms as authored: seeded, they come out the same until a room or the combat changes.
 * DANGER_HITS_STYLES=1 adds one who only mashes and one who dodges (#615).
 */
test.skip(!process.env.DANGER_HITS, 'Set DANGER_HITS=1 to measure hits per room by family');

const SEEDS = Array.from({ length: Number(process.env.DANGER_HITS_SEEDS ?? 8) }, (_, i) => i + 1);
const OUT = process.env.DANGER_HITS_OUT ?? 'docs/pr-media/569/hits';
const ONLY = process.env.DANGER_HITS_ROOMS?.split(',');
/** `family:heir` pairs, comma separated, to measure just those. */
const ONLY_PAIRS = process.env.DANGER_HITS_PAIRS?.split(',');
const ONLY_HEIRS = process.env.DANGER_HITS_HEIRS?.split(',');
const ONLY_FAMILIES = process.env.DANGER_HITS_FAMILIES?.split(',');

/** A tank room is played by each heir three times: having missed the dash strike's hint, having read it, and having missed it but walking away in time (#611). DANGER_HITS_HEIRS narrows it. */
const heirsFor = (heirs: Heir[], room: string): Heir[] => (ROOMS[room]!.states.base.spawns.some((s) => s.kind === 'tank') ? [...heirs, ...heirs.map((h) => (h.strikeAfter === undefined ? learned(h) : missed(h))), ...heirs.map(leaver)] : heirs).filter((h) => !ONLY_HEIRS || ONLY_HEIRS.includes(h.id));

const levelOf = (f: Family): number =>
	dangerLevel({ ...newKingdom('k', 1), items: f.finds, seals: Object.fromEntries(f.seals.map((id) => [id, { broken: true, generation: 1, heirName: 'A', outcome: 'spared' as const }])) });

for (const leg of [...legs('forest'), ...legs('river')]) {
	const room = ROOMS[leg.room]!;
	if (ONLY && !ONLY.includes(leg.room)) continue;
	if (!room.states.base.spawns.length) continue;
	test(`hits in ${leg.room} by family`, async ({ page }) => {
		test.setTimeout(1_800_000);
		const goal = leg.exit ? arrival(room, leg.exit) : { x: 0, z: -0.6 };
		const field = flowField(room, goal);
		const start = arrival(room, leg.entry);
		const cell = Math.floor((start.z + field.depth / 2) / field.cell) * field.nx + Math.floor((start.x + field.width / 2) / field.cell);
		const stops = room.states.base.props
			.filter((p) => p.kind === 'pot' || p.kind === 'crate' || p.kind === 'barrel')
			.map((p) => ({ id: p.id, x: p.x, z: p.z, field: flowField(room, { x: p.x, z: p.z }) }))
			.filter((stop) => stop.field.next[cell]! >= 0);
		const trials: (BotResult & { family: string; level: number; grown: boolean; heir: string; seed: number })[] = [];
		for (const family of FAMILIES) {
			if (ONLY_FAMILIES && !ONLY_FAMILIES.includes(family.id)) continue;
			const level = levelOf(family);
			// No river without the forest's seal; and a fresh family has nothing to grow.
			if (level === 0 && room.area === 'river') continue;
			for (const grown of level === 0 || process.env.DANGER_HITS_GROWN ? [true] : [false, true])
				// The slow beginner is measured where one can be: at the low levels.
				for (const heir of heirsFor([...HEIRS, ...(level < 2 ? [SLOW_HEIR] : []), ...(process.env.DANGER_HITS_STYLES ? [MASHER, DODGER] : [])], leg.room)) {
					if (ONLY_PAIRS && !ONLY_PAIRS.includes(`${family.id}:${heir.id}`)) continue;
					for (const seed of SEEDS) {
						await gotoGame(page, `/?seed=${seed}&skipIntro=1&fresh=1&renderer=none&kingdom=danger-${leg.room}`);
						await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
						const args: BotArgs = { room: leg.room, entry: leg.entry, from: room.doors.find((d) => d.id === leg.entry)!.to, field, stops, out: leg.exit ? outward(room, leg.exit) : null, seed, gameSpeed: 1, damageTaken: 1, heir, family, grown };
						trials.push({ family: family.id, level, grown, heir: heir.id, seed, ...(await page.evaluate(playRoom, args)) });
					}
				}
		}
		mkdirSync(OUT, { recursive: true });
		writeFileSync(`${OUT}/${leg.room}.json`, `${JSON.stringify({ room: leg.room, area: room.area, max: DANGER.max, trials }, null, '\t')}\n`);
	});
}
