import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type StashHook = {
	kingdom: { stashes: { opensFrom: number; opened: boolean; hiddenBy: { generation: number } }[] };
	player: { cinematic: string | null };
	cinematic: string | null;
	ctx: {
		entities: {
			player: { teleport(p: object): void; position: { x: number; z: number } };
			interactables: { all(): { id: string; position(): { x: number; z: number } }[] };
		};
	};
};
const g = <T>(page: Page, fn: (g: StashHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const events = (page: Page) => page.evaluate(() => window.__game!.events);

/** Into the old shrine, standing a step in front of the chest. Returns false if this build's shrine has no stash chest yet. */
async function atTheChest(page: Page): Promise<boolean> {
	await page.evaluate(() => window.__game!.do('enterRoom', 'old-shrine'));
	return g(page, (h) => {
		const chest = h.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest');
		if (!chest) return false;
		const { x, z } = chest.position();
		h.ctx.entities.player.teleport({ x: x - 0.9, y: 0, z: z + 0.9 });
		return true;
	});
}

async function interact(page: Page): Promise<void> {
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
}

async function nextHeir(page: Page, generation: number): Promise<void> {
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.waitForFunction((n) => window.__game!.generation === n, generation);
	if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue !== null)) {
		await page.evaluate(() => window.__game!.do('continueRun'));
	}
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));
}

const cinematicOver = () => !(window.__game as unknown as { cinematic: string | null }).cinematic;

test('generation 1 hides the blade, generation 2 finds it locked, generation 3 opens it', async ({ page }) => {
	test.slow();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'stash-three');
	test.skip(!(await atTheChest(page)), 'old-shrine has no stash-chest in this build yet (#54)');

	// Generation 1: walking up to the chest kneels the heir and leaves the blade.
	await page.waitForFunction(() => (window.__game as unknown as { kingdom: { stashes: unknown[] } }).kingdom.stashes.length === 1);
	expect(await g(page, (h) => h.kingdom.stashes[0])).toMatchObject({ opensFrom: 3, opened: false, hiddenBy: { generation: 1 } });
	await page.waitForFunction(cinematicOver, undefined, { timeout: 15_000 });

	// Generation 2: the crest holds.
	await nextHeir(page, 2);
	await atTheChest(page);
	await interact(page);
	expect(await events(page)).not.toContain('chest:opened');
	expect(await g(page, (h) => h.kingdom.stashes[0]!.opened)).toBe(false);

	// Generation 3: it opens, and the heir can't move until the moment is over.
	await nextHeir(page, 3);
	await atTheChest(page);
	await interact(page);
	await page.waitForFunction(() => window.__game!.events.includes('cinematic:started'));
	const before = await g(page, (h) => ({ ...h.ctx.entities.player.position }));
	await page.evaluate(() => {
		// West, away from the chest the heir kneels beside.
		window.__game!.move(-1, 0);
		window.__game!.press('dash');
		window.__game!.press('attack');
		window.__game!.step(30);
		window.__game!.press('dash', false);
		window.__game!.press('attack', false);
	});
	const during = await g(page, (h) => ({ ...h.ctx.entities.player.position }));
	expect(during.x).toBeCloseTo(before.x, 3);
	expect(during.z).toBeCloseTo(before.z, 3);
	expect(await g(page, (h) => h.player.cinematic)).toBe('stash-open:kneel');
	expect(await events(page)).not.toContain('player:dash');

	await page.waitForFunction(() => window.__game!.events.includes('stash:opened') && window.__game!.events.includes('item:granted'), undefined, { timeout: 15_000 });
	// chest:opened waits for the flare too, so the heirloom chime plays once.
	expect(await events(page)).toContain('chest:opened');
	await page.waitForFunction(cinematicOver, undefined, { timeout: 15_000 });
	expect(await g(page, (h) => h.kingdom.stashes[0]!.opened)).toBe(true);
	// Control is back.
	await page.evaluate(() => window.__game!.step(20));
	const after = await g(page, (h) => ({ ...h.ctx.entities.player.position }));
	expect(Math.abs(after.x - during.x)).toBeGreaterThan(0.2);
	await page.evaluate(() => window.__game!.move(0, 0));
	expect(errors).toEqual([]);
});
