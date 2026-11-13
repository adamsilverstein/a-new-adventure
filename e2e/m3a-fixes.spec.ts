import { expect, test, type Page } from '@playwright/test';
import type { GameHook } from './game';

/**
 * The 200% text fixes from M3a integration (#289): the painted generation card.
 * `PR_MEDIA=before` or `PR_MEDIA=after` also shoots them into docs/pr-media/289/; `before` (run on the
 * code as it was) only shoots, since the checks are what the fix made true.
 */
type Hook = GameHook & { emit(type: string, payload: object): void };

const scale = (page: Page, textScale: number) => page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
const shot = async (page: Page, name: string) => {
	if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/289/${name}-${process.env.PR_MEDIA}.png` });
};
const BEFORE = process.env.PR_MEDIA === 'before';

test.beforeEach(async ({ page }) => {
	// Software GL on a shared machine: the card takes a while to come up.
	test.slow();
	await page.setViewportSize({ width: 1280, height: 720 });
});

test('on the painted card the chronicle line sits under the heir name at 100% and 200% text', async ({ page }) => {
	await page.goto('/?seed=1&fresh=1&kingdom=m3a-fixes-card');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	// The card is up for a few seconds, so each text size gets a card of its own, measured in the page as it opens.
	const card = async (textScale: number) => {
		const next = (await page.evaluate(() => window.__game!.generation)) + 1;
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction((n) => window.__game!.generation === n && document.querySelector('.hud-veil')?.getAttribute('data-mode') === 'card', next);
		await page.waitForFunction(() => document.documentElement.dataset.setpiece === 'card');
		return page.evaluate((s) => {
			const g = window.__game as Hook;
			const text = 'Bryn fell in the reed shallows. Then the river rose, and the mill race went under water.';
			g.do('setSettings', { textScale: s });
			g.emit('bark:show', { id: 'test.chronicle', text, speaker: null, position: null, durationMs: 4000, channel: 'chronicle' });
			g.emit('region:event', { area: 'river', kind: 'flood', generation: g.generation, rooms: ['reed-shallows'] });
			// Layout boxes within the veil: where things rest, whatever their rise animations are doing.
			const at = (sel: string) => {
				const e = document.querySelector<HTMLElement>(sel)!;
				return { top: e.offsetTop, bottom: e.offsetTop + e.offsetHeight, shown: !e.hidden };
			};
			return { name: at('.hud-card-heir'), gen: at('.hud-card-gen'), line: at('.hud-chronicle'), turn: at('.hud-turn'), screen: document.querySelector<HTMLElement>('.hud-veil')!.offsetHeight };
		}, textScale);
	};
	const onCard = () => page.evaluate(() => document.querySelector('.hud-veil')?.getAttribute('data-mode') === 'card');
	for (const textScale of [1, 2]) {
		const at = await card(textScale);
		if (process.env.PR_MEDIA) {
			await page.waitForTimeout(700);
			await shot(page, `card-${textScale * 100}`);
			expect(await onCard(), 'the card was still up for the shot').toBe(true);
		}
		await page.getByRole('button', { name: /^Continue as / }).click();
		await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
		if (BEFORE) continue;
		expect(at.screen).toBe(720);
		for (const part of [at.name, at.gen, at.line, at.turn]) expect(part.shown).toBe(true);
		expect(at.name.bottom, `name above the line at ${textScale}`).toBeLessThanOrEqual(at.line.top);
		expect(at.turn.bottom, `the river's turn above the card at ${textScale}`).toBeLessThanOrEqual(at.gen.top);
		// The line ends 4% of the screen off the bottom, where it always has.
		expect(Math.abs(720 - at.line.bottom - 720 * 0.04), `line's foot at ${textScale}`).toBeLessThanOrEqual(1.5);
		// At 100% two lines fit under the name where it stood (13% up); at 200% the name has moved up to make room.
		if (textScale === 1) expect(Math.abs(720 - at.name.bottom - 720 * 0.13)).toBeLessThanOrEqual(1.5);
		else expect(720 - at.name.bottom).toBeGreaterThan(720 * 0.13 + 20);
	}
	await scale(page, 1);
});
