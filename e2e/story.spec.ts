import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type StoryHook = {
	story: { shown: { id: string; channel: string; speaker: string | null; text: string }[] };
	awaitingContinue: number | null;
	ctx: { entities: { player: { teleport(p: object): void } } };
};
const story = (page: Page) => page.evaluate(() => (window.__game as unknown as StoryHook).story.shown);

test('the first generation card opens the tale', async ({ page }) => {
	await bootGame(page, 'story-first', 'renderer=none');
	expect((await story(page)).map((l) => l.id)).toContain('chronicle.once-upon');
});

/** Fall in `roomId`, then continue as the next heir, back in the village. */
async function dieIn(page: Page, roomId: string, door: string): Promise<void> {
	await page.evaluate(([r, d]) => window.__game!.do('enterRoom', r, d), [roomId, door]);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2);
	// skipIntro continues on its own; press Continue if hud/ is waiting for it.
	if (await page.evaluate(() => (window.__game as unknown as StoryHook).awaitingContinue === 2)) await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));
	await page.waitForFunction(() => window.__game!.currentRoom === 'village');
}

test('after a death and Continue, the chronicle says where the last heir fell', async ({ page }) => {
	test.slow();
	await bootGame(page, 'story-death', 'renderer=none');
	await dieIn(page, 'pot-corridor', 'west');

	const events = await page.evaluate(() => window.__game!.events);
	expect(events.lastIndexOf('bark:show')).toBeGreaterThan(events.lastIndexOf('player:died'));
	const chronicle = (await story(page)).filter((l) => l.channel === 'chronicle').at(-1);
	expect(chronicle?.id).not.toBe('chronicle.once-upon');
	expect(chronicle?.text).toContain('pot corridor');
});

test('after a death in the well yard, the elder names it', async ({ page }) => {
	test.slow();
	await bootGame(page, 'story-elder', 'renderer=none');
	await dieIn(page, 'well-yard', 'east');
	await page.evaluate(() => (window.__game as unknown as StoryHook).ctx.entities.player.teleport({ x: 1.3, y: 0, z: -2.2 }));
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	await page.waitForFunction(() => window.__game!.events.includes('npc:talked'));
	const said = (await story(page)).filter((l) => l.speaker === 'Old Maren').at(-1);
	expect(said?.text).toContain('well yard');
});
