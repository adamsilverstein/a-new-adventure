import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from './game';

/**
 * #449: the press that passes a kingdom's first card is an Interact press, and it used to tick off the Use
 * lesson before the player had used anything. Use is now ticked by a press that reaches something.
 */
type Spot = { id: string; roomId: string; radius: number; enabled(): boolean; position(): { x: number; z: number } };
type Hook = {
	ready: boolean;
	events: string[];
	currentRoom: string | null;
	press(action: string, down?: boolean): void;
	hud: { card: boolean; interact: string | null; teach: { mode: string; tried: string[] } };
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		input: { device: string; held(action: string): boolean };
		entities: { player: { controllable: boolean; teleport(p: object): void } | null; interactables: { all(): Spot[] } };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const tried = (page: Page) => game(page, (g) => g.hud.teach.tried);
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
/** Interact presses that reached the player, and how many reached nothing. */
const interacts = (page: Page) => game(page, (g) => g.bus.log.filter((e) => e.type === 'player:interact').map((e) => e.payload.targetId as string | null));

/** Open a fresh kingdom on its first card, with the controls panel up under it. */
async function bootOnCard(page: Page, kingdom: string): Promise<void> {
	await page.goto(`/?seed=1&fresh=1&title=0&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && (window.__game as unknown as Hook).hud.card);
	await expect.poll(() => game(page, (g) => g.hud.teach.mode)).toBe('controls');
	// The card takes a skip only after half a second, so a press held from the last life doesn't skip it.
	await page.waitForTimeout(700);
}

const cardPassed = (page: Page) => expect.poll(() => game(page, (g) => g.events.includes('intro:finished') && !g.hud.card)).toBe(true);

/** Stand the heir beside someone to talk to in the room they start in. */
async function standByVillager(page: Page): Promise<void> {
	const found = await game(page, (g) => {
		const npc = g.ctx.entities.interactables.all().find((i) => i.id.includes(':npc:') && i.roomId === g.currentRoom && i.enabled());
		if (!npc) return false;
		const p = npc.position();
		g.ctx.entities.player!.teleport({ x: p.x + Math.min(0.9, npc.radius * 0.6), y: 0, z: p.z });
		return true;
	});
	expect(found, 'someone to talk to in the first room').toBe(true);
}

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

test('on the keyboard, E passing the first card does not tick Use, and E on the bank box does', async ({ page }) => {
	await bootOnCard(page, 'use-lesson-keys');
	await page.keyboard.press('KeyE');
	await cardPassed(page);
	await frames(page);
	expect(await tried(page)).not.toContain('interact');

	// A press with nothing in reach is not Use either.
	await page.keyboard.press('KeyE');
	await frames(page);
	expect(await tried(page)).not.toContain('interact');
	expect(await interacts(page)).not.toContainEqual(expect.any(String));

	await game(page, (g) => g.ctx.entities.player!.teleport({ x: -5.4, y: 0, z: -2.2 }));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Bank coins');
	await page.keyboard.press('KeyE');
	await expect.poll(() => tried(page)).toContain('interact');
});

test.describe('on touch', () => {
	test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

	/** A finger down and up at `at`, shorter than a frame. */
	async function tap(page: Page, cdp: CDPSession, at: { x: number; y: number }): Promise<void> {
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, ...at }] });
		await frames(page);
	}

	test('the Interact press that passes the first card does not tick Use, and the Use button on a villager does', async ({ page }) => {
		await bootOnCard(page, 'use-lesson-touch');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
		// The tap that passes the card is an Interact press (#425); held for two frames so the card sees it.
		await game(page, (g) => g.press('interact', true));
		await frames(page);
		await game(page, (g) => g.press('interact', false));
		await cardPassed(page);
		await frames(page);
		expect(await tried(page)).not.toContain('interact');

		await standByVillager(page);
		const use = page.locator('#touch-controls .touch-button[data-action="interact"]');
		await expect(use).toBeVisible();
		const box = (await use.boundingBox())!;
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
		await expect.poll(() => tried(page)).toContain('interact');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
	});
});
