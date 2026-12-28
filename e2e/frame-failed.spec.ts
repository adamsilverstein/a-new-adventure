import type { BrowserContext } from '@playwright/test';
import { bootGame, expect, failedFrames, hideGamepads, test } from './game';

/** Boot, and have one frame throw. */
async function failOne(context: BrowserContext, kingdom: string): Promise<Set<string>> {
	const failed = failedFrames(context);
	const page = await context.newPage();
	await bootGame(page, kingdom);
	await page.evaluate(async () => {
		const { renderer } = window.__game!.ctx as { renderer: { render: unknown } };
		const { render } = renderer;
		renderer.render = () => {
			renderer.render = render;
			throw new Error('a lamp went out');
		};
		for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
	});
	return failed;
}

test('a frame that fails is caught and named', async ({ browser, baseURL }) => {
	// Its own context, or this test would fail.
	// eslint-disable-next-line no-restricted-syntax
	const context = await browser.newContext({ baseURL });
	await hideGamepads(context);
	const failed = await failOne(context, 'frame-failed');
	expect([...failed]).toEqual([expect.stringMatching(/^Frame failed Error: a lamp went out/)]);
	await context.close();
});

test('a test in which a frame fails does not pass', async ({ context }) => {
	const failed = await failOne(context, 'frame-failed-test');
	// Only now, so that nothing before it can be the failure.
	test.fail(failed.size === 1, 'The shared context fails this test on purpose.');
});
