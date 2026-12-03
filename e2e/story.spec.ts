import { expect, test, type Page } from '@playwright/test';
import { bootGame, gotoGame } from './game';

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
	await talkAt(page, 1.3, -2.2);
	const said = (await story(page)).filter((l) => l.speaker === 'Old Maren').at(-1);
	expect(said?.text).toContain('well yard');
});

/**
 * Stand beside a witness and press interact once; the line is said inside the step that reads the press.
 * Counts fired lines, since the event log keeps only the last 200 events.
 *
 * The step after the release matters. Input turns held keys into presses when it polls, at the start of
 * every step and animation frame, and `press(action, false)` only takes effect at the next poll. Called
 * twice in a row with no poll in between, the second press found the key still held and was never a press.
 */
async function talkAt(page: Page, x: number, z: number): Promise<void> {
	type Fired = { story: { fired: Record<string, { count: number }> } };
	const fired = () => page.evaluate(() => Object.values((window.__game as unknown as Fired).story.fired).reduce((n, f) => n + f.count, 0));
	const before = await fired();
	await page.evaluate(
		([px, pz]) => {
			const g = window.__game!;
			(g as unknown as StoryHook).ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.press('interact');
			g.step(1);
			g.press('interact', false);
			g.step(1);
		},
		[x, z],
	);
	expect(await fired()).toBeGreaterThan(before);
}

test('the fisher child stands by the hut and talks', async ({ page }) => {
	await bootGame(page, 'story-fisher', 'renderer=none&room=fishers-hut');
	await page.evaluate(() => window.__game!.do('clearEnemies'));
	await talkAt(page, -1.3, 4.2);
	const said = (await story(page)).filter((l) => l.speaker === 'Minnow').at(-1);
	expect(said?.id).toMatch(/^fisher-child\./);
});

test('after the first death on the river, the card and the elder say where', async ({ page }) => {
	test.slow();
	await bootGame(page, 'story-river', 'renderer=none');
	await dieIn(page, 'mill-race', 'east');
	const chronicle = (await story(page)).filter((l) => l.channel === 'chronicle').at(-1);
	expect(chronicle?.id).toBe('chronicle.river.first');
	expect(chronicle?.text).toContain('mill race');
	// Maren's river line and her general one tie; talking twice hears both, since each is said once per heir.
	await talkAt(page, 1.3, -2.2);
	await talkAt(page, 1.3, -2.2);
	const maren = (await story(page)).filter((l) => l.speaker === 'Old Maren').map((l) => l.id);
	expect(maren).toContain('elder.river.fell');
});

test('a death on Heron island is told without "the", as the island names itself (#380)', async ({ page }) => {
	test.slow();
	await bootGame(page, 'story-island', 'renderer=none');
	await dieIn(page, 'heron-island', 'west');
	const chronicle = (await story(page)).filter((l) => l.channel === 'chronicle').at(-1);
	expect(chronicle?.text).toContain('on Heron island');
	expect(chronicle?.text.toLowerCase()).not.toContain('the heron island');
});

/** PR media: `PR_MEDIA=1 npx playwright test story -g media` writes the river witness shots for #281. */
test('media: the fisher child and the village after a river death', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'story-media-fisher', 'room=fishers-hut');
	await page.evaluate(() => window.__game!.do('clearEnemies'));
	await talkAt(page, -1.4, 5);
	await page.waitForTimeout(700);
	await page.screenshot({ path: 'docs/pr-media/281/fisher-child.png' });

	// Without skipIntro, so the card and its Continue prompt show.
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=story-media-river');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'), null, { timeout: 60_000 });
	await page.evaluate(() => window.__game!.do('enterRoom', 'mill-race', 'east'));
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => (window.__game as unknown as StoryHook).awaitingContinue === 2);
	await page.waitForTimeout(2500);
	await page.screenshot({ path: 'docs/pr-media/281/card-first-river.png' });
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.currentRoom === 'village');
	// Her river line ties with her general one: talk until she says it.
	for (let i = 0; i < 3; i++) {
		await talkAt(page, 1.3, -2.2);
		if ((await story(page)).filter((l) => l.speaker === 'Old Maren').at(-1)?.id === 'elder.river.fell') break;
	}
	await page.waitForTimeout(700);
	await page.screenshot({ path: 'docs/pr-media/281/elder-river.png' });
});
