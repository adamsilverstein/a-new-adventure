import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

// Old Tollan's lines (#282) in the real ruined-bridge, through guardian/'s talk, toll and spare (#278).

interface LogEntry {
	type: string;
	payload: Record<string, unknown>;
}

type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	story: { shown: { id: string; speaker: string | null; text: string }[] };
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: { player: { teleport(p: object): void } };
		bus: { log: LogEntry[]; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
	};
};

/** The south bank beside the toll post: in the post's reach, out of the troll's talk reach. */
const AT_POST = { x: -3, y: 0, z: 12.6 };
/** The south bank in front of the deck: in the troll's talk reach, off the deck and away from the post. */
const TO_TALK = { x: 1.2, y: 0, z: 12 };

const said = (page: Page) => page.evaluate(() => (window.__game as Hook).story.shown.filter((l) => l.speaker === 'Old Tollan'));

/** The real ruined-bridge with a pouch, and a stand-in for loot/'s side of `pouch:spend` (#279) by the same contract. */
async function atBridge(page: Page, kingdom: string, pouch: number, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=ruined-bridge&${query}`);
	await page.evaluate((coins) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = coins;
		g.ctx.bus.on('pouch:spend', (p) =>
			queueMicrotask(() => {
				if (g.ctx.bus.log.some((e) => (e.type === 'pouch:spent' || e.type === 'pouch:refused') && e.payload.requestId === p.requestId)) return;
				const short = g.ctx.run.pouch < (p.coins as number);
				if (!short) g.ctx.run.pouch -= p.coins as number;
				g.emit(short ? 'pouch:refused' : 'pouch:spent', { ...p, pouch: g.ctx.run.pouch });
			}),
		);
	}, pouch);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
}

async function interactAt(page: Page, at: object): Promise<void> {
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	}, at);
}

/** Bring it to sit through combat/: a big blow whenever its club is stuck or it recovers from a throw. */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('setSettings', { damageTaken: 0 });
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z + 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
}

test('the troll greets a first heir, answers a short pouch, and thanks the heir who pays', async ({ page }) => {
	await atBridge(page, 'troll-lines-toll', 12);
	await interactAt(page, TO_TALK);
	await expect.poll(async () => (await said(page)).at(-1)?.id).toBe('troll.short');

	await interactAt(page, AT_POST);
	await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'pouch:refused'));
	await expect.poll(async () => (await said(page)).length).toBe(2);
	// The one light-pouch line for a first meeting is spent: the next best is a first greeting.
	expect((await said(page)).at(-1)?.id).toMatch(/^troll\.(first|first-2|first-3)$/);

	await page.evaluate(() => ((window.__game as Hook).ctx.run.pouch = 45));
	await interactAt(page, AT_POST);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	await expect.poll(async () => (await said(page)).at(-1)?.id).toMatch(/^troll\.paid(-2|-3)?$/);
});

test('the troll speaks as its fight starts and as it yields, then says the spare on the step off', async ({ page }) => {
	await atBridge(page, 'troll-lines-fight', 0);
	await bringLow(page);
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).toBe('kneel');
	const ids = (await said(page)).map((l) => l.id);
	expect(ids[0]).toMatch(/^troll\.fight/);
	expect(ids).toContainEqual(expect.stringMatching(/^troll\.yield/));
	// Fight lines are said once a visit each, however long the fight.
	expect(ids.filter((id) => /^troll\.fight/.test(id))).toHaveLength(1);

	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(1);
	});
	await expect.poll(async () => (await said(page)).at(-1)?.id).toMatch(/^troll\.spared/);
});

/** PR media: `PR_MEDIA=1 npx playwright test troll-lines -g media` shoots a greeting, the toll paid, the yield and the spare. */
test('media: the troll talking, paid, yielding and spared', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await atBridge(page, 'troll-lines-media', 45, '');
	await page.evaluate(() => (window.__game as Hook).do('setSettings', { damageTaken: 0 }));
	await interactAt(page, TO_TALK);
	await page.waitForTimeout(900);
	await page.screenshot({ path: 'docs/pr-media/282/greeting.png' });
	await interactAt(page, AT_POST);
	await page.waitForTimeout(1200);
	await page.screenshot({ path: 'docs/pr-media/282/paid.png' });

	// The next heir: bring it low for the yield, then step off for the spare.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		(g.ctx as unknown as { kingdom: { update(fn: (s: { generation: number }) => void): void } }).kingdom.update((s) => void (s.generation += 1));
		g.do('enterRoom', 'ruined-bridge');
	});
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
	await bringLow(page);
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 0.8, y: 0, z: 8.5 }));
	await page.waitForTimeout(500);
	await page.screenshot({ path: 'docs/pr-media/282/yield.png' });
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.5 });
		g.step(1);
	});
	await page.waitForTimeout(800);
	await page.screenshot({ path: 'docs/pr-media/282/spared.png' });
});
