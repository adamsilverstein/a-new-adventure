import type { Page } from '@playwright/test';
import type { KingdomSave, RoomRecord } from '../src/core/kingdom';
import { expect, gotoGame, test, type GameHook } from './game';

/** #212: the generation card and the Family tab only state what happened. */

type Hook = GameHook & {
	awaitingContinue: number | null;
	story: { shown: { id: string; channel: string; text: string }[] };
	ctx: { entities: { player: { controllable: boolean } } };
};

const MEDIA = 'docs/pr-media/212';
/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test ...`. */
const capture = (page: Page, path: string) => (process.env.CAPTURE === '1' ? page.screenshot({ path }).then(() => undefined) : Promise.resolve());
const RENDERER = process.env.CAPTURE === '1' ? '' : '&renderer=none';

test.beforeEach(() => test.slow());

const room = (stateId = 'base', changedInGeneration = 0, visited = true): RoomRecord => ({ stateId, changedInGeneration, visited, cleared: [], scuffs: [] });
const look = (seed: number, age: 'young' | 'adult' | 'old') => ({ seed, age, params: {} });

/**
 * AI2's kingdom on its third heir: Aldric and Jory fell in the well yard.
 * Osric picked up Aldric's coins; Jory's still lie there, though his record
 * (from loose coins at death) says none were lost. Aldric's death also
 * scorched the bramble path, where no heir has been.
 *
 * Seed 6, not AI2's 3: since #295 the quiet changes land in rooms the family
 * has entered, so a seen room besides the market street changes at Osric's
 * death. That makes `chronicle.remembers` as specific as `chronicle.elders`,
 * and the seeded draw between them picks elders on seed 6 (remembers on 3),
 * before and after remembers dropped to half weight (#323).
 */
function ai2Kingdom(kingdomId: string): KingdomSave {
	return {
		version: 1,
		kingdomId,
		seed: 6,
		generation: 3,
		heir: { name: 'Osric', generation: 3, look: look(303, 'old') },
		bank: 6,
		inheritedChest: { itemId: null, note: null, opened: true },
		rooms: {
			village: room(),
			'well-yard': room('flooded', 2),
			'market-street': room(),
			'back-alley': room(),
			'pot-corridor': room(),
			'bramble-path': room('scorched', 2, false),
		},
		relics: [{ id: 'relic-2', roomId: 'well-yard', position: { x: 1, y: 0, z: 2 }, coins: 2, generation: 2, heirName: 'Jory' }],
		items: ['founders-gauntlets'],
		finds: [{ itemId: 'founders-gauntlets', generation: 1, heirName: 'Aldric', roomId: 'village', source: 'inherited-chest' }],
		stashes: [],
		seals: {},
		waystones: {},
		regionEvents: [],
		systems: {},
		guardians: {},
		history: [
			{
				generation: 1,
				heirName: 'Aldric',
				cause: 'died',
				roomId: 'well-yard',
				coinsBanked: 6,
				coinsLost: 2,
				look: look(101, 'young'),
				changes: [
					{ roomId: 'well-yard', from: 'base', to: 'flooded', reason: 'died' },
					{ roomId: 'bramble-path', from: 'base', to: 'scorched', reason: 'time' },
				],
				finds: ['founders-gauntlets'],
				recovered: [{ coins: 2, by: 'Osric' }],
			},
			{ generation: 2, heirName: 'Jory', cause: 'died', roomId: 'well-yard', coinsBanked: 0, coinsLost: 0, look: look(202, 'adult'), changes: [], finds: [] },
		],
	};
}

async function boot(page: Page, kingdom: string): Promise<void> {
	const save = JSON.stringify(ai2Kingdom(kingdom));
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s), [kingdom, save]);
	await gotoGame(page, `/?seed=1&kingdom=${kingdom}${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
}

test('the gen 4 card names the whole line, and the Family tab tracks every heir’s coins', async ({ page }) => {
	await boot(page, 'family-story');
	// Osric falls in the market street with an empty pouch.
	await page.evaluate(() => window.__game!.do('enterRoom', 'market-street', 'south'));
	await page.waitForFunction(() => window.__game!.currentRoom === 'market-street');
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game!.generation === 4, undefined, { timeout: 15_000 });
	const card = page.locator('.hud-chronicle');
	await expect(card).toBeVisible();
	await expect(page.getByRole('button', { name: /^Continue as / })).toBeVisible({ timeout: 8000 });
	await capture(page, `${MEDIA}/after-1-card.png`);
	const text = (await card.textContent()) ?? '';
	expect(text).toContain('First Aldric, then Jory, then Osric, who fell on Market street.');
	// The bramble path is off the map: never named. Since #295 the other changed room is
	// one an heir has seen, so the card may count it ("and one other place").
	expect(text).not.toMatch(/bramble path/i);

	await page.getByRole('button', { name: /^Continue as / }).click();
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.keyboard.press('KeyM');
	await page.locator('#tab-family').click();
	const heirs = page.locator('.family-heir');
	await expect(heirs).toHaveCount(4);
	await capture(page, `${MEDIA}/after-2-family.png`);
	await expect(heirs.nth(0)).toContainText('2 coins picked up by Osric');
	await expect(heirs.nth(0)).not.toContainText('left where they fell');
	await expect(heirs.nth(0)).toContainText('In their time, the bramble path changed');
	await expect(heirs.nth(1)).toContainText('2 coins still lie in the well yard');
});
