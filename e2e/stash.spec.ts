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

	// Generation 3: it opens, and the heir can't move until the moment is over. The page's loop runs in real
	// time between evaluate calls, so everything timed against the cinematic (skippable after 2 s) happens
	// inside one call, on simulation steps only.
	await nextHeir(page, 3);
	await atTheChest(page);
	const run = await page.evaluate(() => {
		const g = window.__game as unknown as {
			press(a: string, down?: boolean): void;
			move(x: number, y: number): void;
			step(n: number): void;
			events: string[];
			cinematic: string | null;
			player: { cinematic: string | null };
			ctx: { entities: { player: { position: { x: number; z: number } } } };
		};
		const at = () => ({ x: g.ctx.entities.player.position.x, z: g.ctx.entities.player.position.z });
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		const started = g.events.lastIndexOf('cinematic:started') > g.events.lastIndexOf('player:interact');
		const before = at();
		// Half a second in: well before skipAfterMs, so these presses must do nothing at all.
		g.move(-1, 0);
		g.press('dash');
		g.press('attack');
		g.step(30);
		g.press('dash', false);
		g.press('attack', false);
		g.move(0, 0);
		const during = at();
		const held = { player: g.player.cinematic, camera: g.cinematic, dashed: g.events.includes('player:dash') };
		// Past 2 s an attack skips: the camera eases back (0.9 s) and the blade is still handed over.
		g.step(100);
		g.press('attack');
		g.step(2);
		g.press('attack', false);
		g.step(60);
		return { started, before, during, held, skippedBy: g.cinematic, tail: g.events.slice(g.events.lastIndexOf('player:interact')) };
	});
	expect(run.started).toBe(true);
	expect(run.during.x).toBeCloseTo(run.before.x, 3);
	expect(run.during.z).toBeCloseTo(run.before.z, 3);
	expect(run.held).toEqual({ player: 'stash-open:kneel', camera: 'stash-open:kneel', dashed: false });
	// About 3.2 s of a 5.4 s shot: only the skip can have ended it.
	expect(run.skippedBy).toBeNull();
	for (const e of ['chest:opened', 'stash:opened', 'item:granted', 'cinematic:ended']) expect(run.tail).toContain(e);
	expect(run.tail.filter((e) => e === 'chest:opened')).toHaveLength(1);
	expect(await g(page, (h) => h.kingdom.stashes[0]!.opened)).toBe(true);
	// Control is back: walk out to the right, away from the chest the heir knelt beside.
	await page.evaluate(() => {
		window.__game!.move(1, 0);
		window.__game!.step(20);
		window.__game!.move(0, 0);
	});
	const after = await g(page, (h) => ({ ...h.ctx.entities.player.position }));
	expect(Math.abs(after.x - run.during.x)).toBeGreaterThan(0.2);
	expect(errors).toEqual([]);
});
