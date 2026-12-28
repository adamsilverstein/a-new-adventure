import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { ROOMS } from '../src/systems/world/rooms';
import { expect, gotoGame, test, type GameHook } from './game';

/**
 * Kingdoms played on older builds must load in this one with nothing lost. Each file in `saves/` is what that
 * commit's own build wrote to localStorage after its smoke spec's steps, not a hand-made shape. Never edit or
 * regenerate them to make a test pass; add a new one when a milestone ships.
 */
const SAVES = [
	{ name: 'M2 (208570ee, 2026-10-29)', file: 'm2-208570ee.json' },
	{ name: 'early M3a (16ec1806, 2026-11-11)', file: 'm3a-16ec1806.json' },
];

type Hook = GameHook & {
	kingdom: KingdomSave;
	bus: { log: { type: string; payload: { itemId?: string } }[] };
	magic: { items: string[]; stacks: Record<string, number> };
	awaitingContinue: number | null;
	guardian: { state: string } | null;
	riverKitLoaded: boolean;
	world: { doors: { id: string; sealed: boolean; blocked: boolean }[] };
	ctx: { entities: { player: { teleport(p: object): void } } };
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const stored = (page: Page, id: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!) as KingdomSave, `ana:kingdom:${id}`);

/** Boots on what is stored: no `fresh=1`. Waits for the river kit, or timing would decide which kit river rooms build from. */
async function load(page: Page, id: string): Promise<void> {
	await gotoGame(page, `/?seed=1&skipIntro=1&renderer=none&kingdom=${id}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as Hook).riverKitLoaded);
}

/** The parts of the systems' own slices that a load leaves alone. Missing in M2: `riverReachedIn`. */
interface Slices {
	generation: { changes: unknown; riverReachedIn?: number | null };
	guardian: unknown;
	magic: Record<string, unknown>;
	story: { fired: Record<string, { count: number; lastGeneration: number }>; chronicle: unknown };
}
const slices = (k: KingdomSave) => k.systems as unknown as Slices;

/** The family's progress: all of it must come through a load untouched. */
const progress = ({ generation, heir, bank, items, finds, stashes, relics, history, seals, inheritedChest }: KingdomSave) => ({ generation, heir, bank, items, finds, stashes, relics, history, seals, inheritedChest });

for (const { name, file } of SAVES) {
	const save = JSON.parse(readFileSync(new URL(`./saves/${file}`, import.meta.url), 'utf8')) as KingdomSave;
	const id = save.kingdomId;

	test.describe(`a save from ${name}`, () => {
		let errors: string[];
		test.beforeEach(async ({ page }) => {
			errors = [];
			page.on('pageerror', (e) => errors.push(e.message));
			// The loop catches a system's exception and logs it, so a broken frame only shows here.
			page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
			// Only the first load finds the old save; a reload finds what this build wrote.
			await page.addInitScript(([k, s]) => localStorage.getItem(k!) ?? localStorage.setItem(k!, s!), [`ana:kingdom:${id}`, JSON.stringify(save)]);
			await load(page, id);
		});
		test.afterEach(() => expect(errors).toEqual([]));

		test('loads with the family, its coins, items and deeds intact, and keeps them through a save and reload', async ({ page }) => {
			const check = (k: KingdomSave) => {
				expect(progress(k)).toEqual(progress(save));
				for (const [guardian, memory] of Object.entries(save.guardians)) expect(k.guardians[guardian], guardian).toMatchObject({ ...memory });
				for (const [room, record] of Object.entries(save.rooms)) {
					expect(k.rooms[room], room).toEqual(record);
				}
				// M2 had no river, so no turns to keep. Its waystones light on load, which 'plays on' checks.
				expect(k.regionEvents).toEqual(save.regionEvents ?? []);
				if (save.waystones) expect(k.waystones).toMatchObject(save.waystones);
				// The one at the ring wakes for a family that had reached the stag before it stood there (#802).
				expect(!!k.waystones['mushroom-ring']).toBe(!!save.rooms['guardian-glade']?.visited);
				const [now, then] = [slices(k), slices(save)];
				expect(now.generation.changes).toEqual(then.generation.changes);
				expect(now.generation.riverReachedIn ?? null).toBe(then.generation.riverReachedIn ?? null);
				expect(now.guardian).toEqual(then.guardian);
				// The river shrine's offers join an M2 save's on load.
				expect(now.magic).toMatchObject(then.magic);
				expect(now.story.chronicle).toEqual(then.story.chronicle);
				// Walking about tells more lines, so a count can grow, but none told before is forgotten.
				for (const [line, told] of Object.entries(then.story.fired)) {
					const rec = now.story.fired[line] ?? { count: 0, lastGeneration: 0 };
					expect(rec.count, line).toBeGreaterThanOrEqual(told.count);
					// Cooldowns count from it: only telling the line again may move it, to the living heir's generation.
					expect(rec.lastGeneration, line).toBe(rec.count > told.count ? k.generation : told.lastGeneration);
				}
			};
			check(await game(page, (g) => g.kingdom));
			// The items still work, not only sit in the save.
			const stacks = await game(page, (g) => g.magic.stacks);
			expect(Object.keys(stacks).sort()).toEqual([...save.items].sort());

			await page.evaluate(() => window.__game!.do('enterRoom', 'back-alley'));
			expect((await stored(page, id)).rev, 'this build has saved over it').toBeGreaterThan(0);
			check(await stored(page, id));
			await load(page, id);
			check(await game(page, (g) => g.kingdom));
		});

		test('builds every room it knows in its saved state', async ({ page }) => {
			// A state this build no longer has would quietly build as the base room, with `roomState` still saying the old name.
			const unknown = Object.entries(save.rooms).filter(([room, r]) => !ROOMS[room]?.states[r.stateId]);
			expect(unknown.map(([room, r]) => `${room}/${r.stateId}`)).toEqual([]);
			const built = await page.evaluate((rooms) => {
				const g = window.__game as Hook;
				g.do('setSettings', { damageTaken: 0 });
				return rooms.map((room) => {
					g.do('enterRoom', room);
					g.step(2);
					return [g.currentRoom, g.roomState];
				});
			}, Object.keys(save.rooms));
			expect(built).toEqual(Object.entries(save.rooms).map(([room, r]) => [room, r.stateId]));
		});

		test('plays on: the forest seal stays broken, the last relic is recovered, and the next heir inherits it all', async ({ page }) => {
			// The broken seal keeps the river open. Waystones came after M2, and light for a family that broke it earlier.
			await page.evaluate(() => window.__game!.do('enterRoom', 'seal-stone', 'south'));
			expect(await game(page, (g) => g.world.doors.find((d) => d.id === 'river'))).toMatchObject({ sealed: false, blocked: false });
			expect(await game(page, (g) => g.kingdom.waystones)).toMatchObject({ 'village-square': { lit: true }, 'seal-stone': { lit: true } });

			const relic = save.relics.at(-1)!;
			await page.evaluate((relic) => {
				const g = window.__game as Hook;
				g.do('setSettings', { damageTaken: 0 });
				g.do('enterRoom', relic.roomId);
				g.do('clearEnemies');
				g.ctx.entities.player.teleport({ ...relic.position });
			}, relic);
			await page.waitForFunction(() => window.__game!.events.includes('relic:recovered'));
			expect((await game(page, (g) => g.kingdom.relics)).map((r) => r.id)).toEqual(save.relics.slice(0, -1).map((r) => r.id));
			await page.waitForFunction((coins) => window.__game!.pouch >= coins, relic.coins);

			await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
			await page.evaluate(() => window.__game!.do('nextGeneration'));
			await page.waitForFunction((n) => {
				const g = window.__game as Hook;
				if (g.awaitingContinue) g.do('continueRun');
				return g.generation === n && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('generation:started');
			}, save.generation + 1);
			const next = await game(page, (g) => g.kingdom);
			// The only change to the family's story: the fallen heir's coins are marked as found, and by whom.
			const told = structuredClone(save.history);
			told.at(-1)!.recovered = [{ coins: relic.coins, by: save.heir.name }];
			expect(next.history.slice(0, -1)).toEqual(told);
			expect(next.history.at(-1)).toMatchObject({ generation: save.generation, heirName: save.heir.name });
			expect(next.items).toEqual(save.items);
			expect(next.bank).toBeGreaterThanOrEqual(save.bank);
		});
	});
}

test('a troll spared on an early M3a build is still a friend on its mended bridge', async ({ page }) => {
	const save = JSON.parse(readFileSync(new URL('./saves/m3a-16ec1806.json', import.meta.url), 'utf8')) as KingdomSave;
	await page.addInitScript(([k, s]) => localStorage.setItem(k!, s!), [`ana:kingdom:${save.kingdomId}`, JSON.stringify(save)]);
	await load(page, save.kingdomId);
	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge', 'south'));
	expect(ROOMS['ruined-bridge']!.states.mended).toBeDefined();
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('mended');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
});
