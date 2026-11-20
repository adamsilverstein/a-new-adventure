import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const MEDIA = 'docs/pr-media/river-followups';

/** Put `roomId` in `stateId` as a change the last heir caused. Rebuilds the room if the heir is in it. */
async function setState(page: Page, roomId: string, stateId: string): Promise<void> {
	await page.evaluate(
		([id, state]) => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			Object.assign(g.ctx.kingdom.room(id), { stateId: state, changedInGeneration: 1 });
			if (g.currentRoom === id) g.do('reloadRoom');
		},
		[roomId, stateId],
	);
}

/** Ids of the witnesses standing in the current room. */
const witnesses = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Any;
		return (g.ctx.entities.interactables.all() as { id: string }[]).map((i) => i.id).filter((id) => id.startsWith(`${g.currentRoom}:npc:`)).sort();
	});

/**
 * Stand at (x, z), press interact, and give back who spoke. Polls, as story.spec does: the line
 * follows the press by a frame or two. Counts spoken lines only, since the room's place line can land in between.
 */
async function talkAt(page: Page, x: number, z: number): Promise<string | null> {
	const spoken = () => page.evaluate(() => ((window.__game as Any).story.shown as { speaker: string | null }[]).filter((l) => l.speaker).map((l) => l.speaker));
	const shown = async () => (await spoken()).length;
	const before = await shown();
	await page.evaluate(
		([px, pz]) => {
			const g = window.__game as Any;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.press('interact');
			g.step(2);
			g.press('interact', false);
			// Polls the release, so the next call's press is a press: without it, two talks with no frame between lose the second.
			g.step(1);
		},
		[x, z],
	);
	await expect.poll(shown).toBeGreaterThan(before);
	return (await spoken()).at(-1) ?? null;
}

/** Every door tell caption built in the room. */
const captions = (page: Page) =>
	page.evaluate(() => {
		const out: string[] = [];
		(window.__game as Any).ctx.scene.traverse((o: Any) => {
			if (o.isSprite && o.userData.caption) out.push(o.userData.caption);
		});
		return out;
	});

test("the miller's family are home once the yard is mended, and not before", async ({ page }) => {
	await bootGame(page, 'river-followups-mill', 'room=mill-race&renderer=none');
	expect(await witnesses(page)).toEqual([]);
	await setState(page, 'mill-race', 'cleared');
	expect(await witnesses(page)).toEqual(['mill-race:npc:miller', 'mill-race:npc:miller-child']);
	expect(await talkAt(page, -5, 1.5)).toBe('Agnes the miller');
	expect(await talkAt(page, -6, 4.5)).toBe("Tam, the miller's boy");
});

test('the ferryman stands at the jetty once the ferry runs, and not before', async ({ page }) => {
	await bootGame(page, 'river-followups-ferry', 'room=ferry-landing&renderer=none');
	expect(await witnesses(page)).toEqual([]);
	await setState(page, 'ferry-landing', 'cleared');
	expect(await witnesses(page)).toEqual(['ferry-landing:npc:ferryman']);
	expect(await talkAt(page, 2.5, -1.8)).toBe('Hobb the ferryman');
});

test("the door to the troll's cairn says a cairn was raised, not that a floor gave way", async ({ page }) => {
	await bootGame(page, 'river-followups-cairn', 'room=otter-holt&renderer=none');
	await setState(page, 'bridge-foot', 'cairn');
	await page.evaluate(() => (window.__game as Any).do('reloadRoom'));
	// The door's caption and its screen-edge pin both carry it.
	expect([...new Set(await captions(page))]).toEqual(['A cairn was raised']);
});

/** #417's shot: `MEDIA_417=after npx playwright test e2e/river-followups.spec.ts -g "weir"`. */
test("the weir's broken boards are named on its door and in the Family tab, not a floor that gave way (#417)", async ({ page }) => {
	// The shot draws the scene, which is slow on software GL.
	if (process.env.MEDIA_417) test.setTimeout(180_000);
	await bootGame(page, 'river-followups-weir', `room=otter-holt${process.env.MEDIA_417 ? '' : '&renderer=none'}`);
	await setState(page, 'weir', 'collapsed');
	await page.evaluate(() => (window.__game as Any).do('reloadRoom'));
	expect([...new Set(await captions(page))]).toEqual(['The boards came down']);

	// The Family tab reads the same caption for what an heir changed.
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.kingdom.update((k: Any) => {
			k.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'weir', coinsBanked: 0, coinsLost: 0, changes: [{ roomId: 'weir', from: 'base', to: 'collapsed', reason: 'died' }] });
			k.generation = 2;
			k.heir = { ...k.heir, name: 'Brenna', generation: 2 };
		});
	});
	await page.keyboard.press('KeyM');
	await page.locator('#tab-family').click();
	const card = page.locator('.family-heir').first();
	await expect(card).toContainText('Changed the weir: the boards came down');
	await expect(card).not.toContainText('floor gave way');
	if (process.env.MEDIA_417) await card.screenshot({ path: `docs/pr-media/417/${process.env.MEDIA_417}-family-weir.png` });
});

/** PR media: `PR_MEDIA=1 npx playwright test river-followups -g media` shoots the witnesses and the cairn caption. */
test('media: the witnesses at home and the cairn caption', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	mkdirSync(MEDIA, { recursive: true });
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'river-followups-media', 'room=mill-race');
	await setState(page, 'mill-race', 'cleared');
	await talkAt(page, -5, 1.5);
	await page.waitForTimeout(900);
	await page.screenshot({ path: `${MEDIA}/mill-race-cleared.png` });

	await setState(page, 'ferry-landing', 'cleared');
	await page.evaluate(() => (window.__game as Any).do('enterRoom', 'ferry-landing', 'south'));
	await talkAt(page, 2.5, -1.8);
	await page.waitForTimeout(900);
	await page.screenshot({ path: `${MEDIA}/ferry-landing-cleared.png` });

	await setState(page, 'ferry-landing', 'flooded');
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('reloadRoom');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -5 });
	});
	await page.waitForTimeout(900);
	await page.screenshot({ path: `${MEDIA}/ferry-landing-flood-cut.png` });

	await setState(page, 'bridge-foot', 'cairn');
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('enterRoom', 'otter-holt', 'east');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -5, y: 0, z: 0 });
	});
	await page.waitForTimeout(900);
	await page.screenshot({ path: `${MEDIA}/cairn-caption.png` });
});
