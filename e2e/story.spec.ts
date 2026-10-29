import { expect, test } from '@playwright/test';
import { bootGame } from './game';

type StoryHook = { story: { shown: { id: string; channel: string; text: string }[] }; awaitingContinue: number | null };
const story = (page: import('@playwright/test').Page) => page.evaluate(() => (window.__game as unknown as StoryHook).story.shown);

test('the first generation card opens the tale', async ({ page }) => {
	await bootGame(page, 'story-first');
	expect((await story(page)).map((l) => l.id)).toContain('chronicle.once-upon');
});

test('after a death and Continue, the chronicle says where the last heir fell', async ({ page }) => {
	test.slow();
	await bootGame(page, 'story-death');
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2, undefined, { timeout: 10_000 });
	// skipIntro continues on its own; press Continue if hud/ is waiting for it.
	if (await page.evaluate(() => (window.__game as unknown as StoryHook).awaitingContinue === 2)) await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));

	const events = await page.evaluate(() => window.__game!.events);
	expect(events.lastIndexOf('bark:show')).toBeGreaterThan(events.lastIndexOf('player:died'));
	const chronicle = (await story(page)).filter((l) => l.channel === 'chronicle').at(-1);
	expect(chronicle?.id).not.toBe('chronicle.once-upon');
	expect(chronicle?.text).toContain('pot corridor');
});
