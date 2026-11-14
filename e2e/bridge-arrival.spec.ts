import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

// Walking into the troll's room with the move key held never starts the fight (#334).

type Hook = GameHook & {
	guardian: { state: string; disposition: string; held: boolean; x: number; z: number; floor: { x: number; z: number; w: number; d: number } } | null;
	toll: { open: boolean } | null;
	hud: { interact: string | null };
	ctx: { run: { pouch: number }; entities: { player: { teleport(p: object): void } }; bus: { log: { type: string; payload: Record<string, unknown> }[] } };
};

const game = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Hook;
		return { room: g.currentRoom, at: g.playerPosition!, guardian: g.guardian, toll: g.toll, prompt: g.hud.interact, pouch: g.pouch };
	});

/** Hold a move for `steps` fixed steps, then let go. The release only takes effect at the next poll, so step once more. */
async function walk(page: Page, x: number, y: number, steps: number): Promise<void> {
	await page.evaluate(
		([mx, my, n]) => {
			const g = window.__game!;
			g.move(mx!, my!);
			g.step(n);
			g.move(0, 0);
			g.step(1);
		},
		[x, y, steps],
	);
}

/** Walk in a straight line to a point with the move held, as a player does, then let go. */
async function walkTo(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(
		([tx, tz]) => {
			const g = window.__game!;
			for (let i = 0; i < 240; i++) {
				const p = g.playerPosition!;
				const d = Math.hypot(tx! - p.x, tz! - p.z);
				if (d < 0.15) break;
				g.move((tx! - p.x) / d, (tz! - p.z) / d);
				g.step(1);
			}
			g.move(0, 0);
			g.step(1);
		},
		[x, z],
	);
}

async function press(page: Page, action: 'interact' | 'attack'): Promise<void> {
	await page.evaluate((a) => {
		const g = window.__game!;
		g.press(a);
		g.step(2);
		g.press(a, false);
		g.step(2);
	}, action);
}

/** From bridge-foot, hold north through the door and for `after` steps more, without ever letting go. */
async function carriedIn(page: Page, kingdom: string, after: number): Promise<void> {
	await bootGame(page, kingdom, 'room=bridge-foot&renderer=none');
	await page.evaluate((n) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = 40;
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.step(n);
	}, after);
}

test('a heir carried through the door stops short of the deck, then talks and pays', async ({ page }) => {
	// Two seconds with the key still down: QA's 200 ms hold had the fight started (#334).
	await carriedIn(page, 'bridge-arrival-pay', 120);
	let s = await game(page);
	expect(s.room).toBe('ruined-bridge');
	const edge = s.guardian!.floor.z + s.guardian!.floor.d / 2;
	expect(s.at.z).toBeGreaterThan(edge);
	expect(s.guardian).toMatchObject({ state: 'guard', held: true });
	expect(s.toll?.open).toBe(true);

	// Let go: the bar lifts once the heir has stopped, and the troll will talk from where the heir stands.
	await walk(page, 0, 0, 30);
	s = await game(page);
	expect(s.guardian).toMatchObject({ state: 'guard', held: false });
	expect(s.at.z).toBeGreaterThan(edge);
	expect(s.prompt).toContain('Talk');
	await press(page, 'interact');
	expect(await page.evaluate(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'npc:talked' && e.payload.npcId === 'troll'))).toBe(true);

	// Along the bank to the post (clear of the door's opening), and pay.
	await walkTo(page, -1.7, s.at.z);
	await walkTo(page, -1.7, 12.4);
	await walkTo(page, -3, 12.4);
	s = await game(page);
	expect(s.room).toBe('ruined-bridge');
	expect(s.at.x).toBeCloseTo(-3, 0);
	expect(s.prompt).toContain('Pay 30');
	await press(page, 'interact');
	s = await game(page);
	expect(s.pouch).toBe(10);
	expect(s.guardian).toMatchObject({ state: 'friendly', disposition: 'friendly' });
});

test('after letting go, a step onto the deck on purpose starts the fight', async ({ page }) => {
	await carriedIn(page, 'bridge-arrival-step', 30);
	await walk(page, 0, 0, 30);
	expect((await game(page)).guardian?.state).toBe('guard');
	await walk(page, 0, -1, 20);
	const s = await game(page);
	expect(s.at.z).toBeLessThan(s.guardian!.floor.z + s.guardian!.floor.d / 2);
	expect(s.guardian?.state).not.toBe('guard');
	expect(s.toll?.open).toBe(false);
});

test('a heir who walks in with no key held can step straight on', async ({ page }) => {
	await bootGame(page, 'bridge-arrival-free', 'room=bridge-foot&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -6.4 });
		g.move(0, -1);
		for (let i = 0; i < 60 && g.currentRoom !== 'ruined-bridge'; i++) {
			g.step(1);
			// Let go on the last step before the door, as a tap does.
			if (g.playerPosition!.z < -6.9) g.move(0, 0);
		}
	});
	const s = await game(page);
	expect(s.room).toBe('ruined-bridge');
	expect(s.guardian).toMatchObject({ state: 'guard', held: false });
});

/** PR screenshots, only when asked: `PR_MEDIA=1 npx playwright test e2e/bridge-arrival.spec -g media`. `MEDIA_TAG=before` names a set shot on main. */
test('media: a real W held through the north door, and a second after', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	const tag = process.env.MEDIA_TAG ?? 'after';
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, `bridge-arrival-media-${tag}`, 'room=bridge-foot');
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 0, y: 0, z: -5 }));
	await page.keyboard.down('KeyW');
	await page.waitForFunction(() => window.__game!.currentRoom === 'ruined-bridge');
	await page.waitForTimeout(1800);
	await page.screenshot({ path: `docs/pr-media/334/${tag}-bridge-arrival-key-held.png` });
	await page.keyboard.up('KeyW');
	await page.waitForTimeout(600);
	const s = await game(page);
	console.log(`${tag}: z ${s.at.z.toFixed(2)}, troll ${s.guardian?.state}, toll open ${s.toll?.open}`);
});
