import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// A heir who runs past the troll (#436): the river seal answers, and the deck is open on the way back.

type Hook = GameHook & {
	guardian: { state: string; held: boolean; x: number; z: number; floor: { x: number; z: number; w: number; d: number } } | null;
	seal: { ready: boolean; broken: boolean } | null;
	toll: { open: boolean } | null;
	hud: { interact: string | null; barks: unknown };
	ctx: { run: { pouch: number }; entities: { player: { teleport(p: object): void } }; bus: { log: { type: string; payload: Record<string, unknown> }[] } };
};

const TROLL_LINE = 'The seal holds. The troll on the bridge still keeps it. Pay it, spare it or fell it.';

const game = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Hook;
		return { room: g.currentRoom, at: g.playerPosition!, guardian: g.guardian, seal: g.seal, toll: g.toll, prompt: g.hud.interact };
	});

/** The barred seal's lines so far, and the knocks that went with them. */
const answers = (page: Page) =>
	page.evaluate(() => {
		const log = (window.__game as Hook).ctx.bus.log;
		return {
			lines: log.filter((e) => e.type === 'bark:show' && e.payload.id === 'seal-barred').map((e) => e.payload.text as string),
			knocks: log.filter((e) => e.type === 'fx:sound' && e.payload.cue === 'blocked').length,
		};
	});

/**
 * Run past the guarding troll with the move held: along the deck's east side (clear of the missing
 * planks), through the north door. Healed each step, so its club can't end the run.
 */
async function runPast(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=ruined-bridge&${query}`);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		const go = (tx: number, tz: number): void => {
			for (let i = 0; i < 900 && g.currentRoom === 'ruined-bridge'; i++) {
				const p = g.playerPosition!;
				const d = Math.hypot(tx - p.x, tz - p.z);
				if (d < 0.2) return;
				g.move((tx - p.x) / d, (tz - p.z) / d);
				g.do('healPlayer', 3);
				g.step(1);
			}
		};
		go(1.9, 10.4);
		go(1.9, -10.4);
		go(0, -10.6);
		go(0, -14);
		g.move(0, 0);
		g.step(1);
	});
}

/** Walk in a straight line to a point with the move held, then let go. */
async function walkTo(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(
		([tx, tz]) => {
			const g = window.__game!;
			for (let i = 0; i < 300; i++) {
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

async function press(page: Page, action: 'interact'): Promise<void> {
	await page.evaluate((a) => {
		const g = window.__game!;
		g.press(a);
		g.step(2);
		g.press(a, false);
		g.step(2);
	}, action);
}

test('past a guarding troll, the river seal answers; back through the north door with the move held, the deck is open', async ({ page }) => {
	await runPast(page, 'troll-pass');
	let s = await game(page);
	expect(s.room).toBe('river-seal');
	expect(s.seal).toMatchObject({ ready: false, broken: false });

	// At the stone: a prompt, and on the press a line that says who keeps it and what to do.
	await walkTo(page, 0, -0.4);
	s = await game(page);
	expect(s.room).toBe('river-seal');
	expect(s.prompt).toContain('Try the seal');
	// One evaluate for the press and the mashing: the page's own loop runs between evaluates, so the 4.5 s repeat is counted in steps here, never in wall time.
	const pressed = await page.evaluate(() => {
		const g = window.__game as Hook;
		const tap = (): void => {
			g.press('interact');
			g.step(2);
			g.press('interact', false);
			g.step(2);
		};
		const said = () => {
			const log = g.ctx.bus.log;
			return {
				lines: log.filter((e) => e.type === 'bark:show' && e.payload.id === 'seal-barred').map((e) => e.payload.text as string),
				knocks: log.filter((e) => e.type === 'fx:sound' && e.payload.cue === 'blocked').length,
			};
		};
		tap();
		const first = { ...said(), barks: JSON.stringify(g.hud.barks) };
		// Mashing the key says it once, and nothing breaks.
		for (let i = 0; i < 8; i++) tap();
		return { first, mashed: said(), seal: g.seal };
	});
	expect(pressed.first).toMatchObject({ lines: [TROLL_LINE], knocks: 1 });
	expect(pressed.first.barks).toContain(TROLL_LINE);
	expect(pressed.mashed).toEqual({ lines: [TROLL_LINE], knocks: 1 });
	expect(pressed.seal).toMatchObject({ broken: false });

	// Back to the bridge with the move held all the way: no bar at the north end, so the heir walks on to the deck.
	// The arrival is read in the evaluate that makes it, and the move is let go before it returns: a move held
	// across evaluates would let the page's own loop walk the heir on before the read.
	const back = await page.evaluate(() => {
		const g = window.__game as Hook;
		const snap = () => ({ room: g.currentRoom, at: { ...g.playerPosition! }, guardian: g.guardian && { ...g.guardian }, prompt: g.hud.interact });
		g.move(0, 1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		const arrived = snap();
		for (let i = 0; i < 90; i++) {
			g.do('healPlayer', 3);
			g.step(1);
		}
		g.move(0, 0);
		g.step(1);
		return { arrived, on: snap() };
	});
	const { arrived, on } = back;
	expect(arrived.room).toBe('ruined-bridge');
	expect(arrived.guardian).toMatchObject({ state: 'guard', held: false });
	const north = arrived.guardian!.floor.z - arrived.guardian!.floor.d / 2;
	expect(arrived.at.z).toBeLessThan(north);
	// The troll is at the deck's other end, out of talk reach: the hold would have had nothing to offer.
	expect(Math.hypot(arrived.guardian!.x - arrived.at.x, arrived.guardian!.z - arrived.at.z)).toBeGreaterThan(8);
	expect(on.room).toBe('ruined-bridge');
	expect(on.at.z).toBeGreaterThan(north + 1);
	// The step on was the heir's own, so the troll answers it.
	expect(on.guardian?.state).not.toBe('guard');
});

test('the south door still holds a heir carried in, as #334 built it', async ({ page }) => {
	await bootGame(page, 'troll-pass-south', 'room=bridge-foot&renderer=none');
	// One evaluate, with the move let go before it returns (see above).
	const { held, free } = await page.evaluate(() => {
		const g = window.__game as Hook;
		const snap = () => ({ room: g.currentRoom, at: { ...g.playerPosition! }, guardian: g.guardian && { ...g.guardian }, toll: g.toll && { ...g.toll }, prompt: g.hud.interact });
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.step(120);
		const held = snap();
		g.move(0, 0);
		g.step(30);
		return { held, free: snap() };
	});
	expect(held.room).toBe('ruined-bridge');
	expect(held.guardian).toMatchObject({ state: 'guard', held: true });
	expect(held.at.z).toBeGreaterThan(held.guardian!.floor.z + held.guardian!.floor.d / 2);
	expect(held.toll?.open).toBe(true);
	expect(free.guardian).toMatchObject({ state: 'guard', held: false });
	expect(free.prompt).toContain('Talk');
});

/** PR screenshot, only when asked: `PR_MEDIA=1 npx playwright test e2e/troll-pass.spec.ts -g media`. */
test('media: the barred river seal answers', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await runPast(page, 'troll-pass-media', 'renderer=webgl');
	await walkTo(page, 0, -0.4);
	await press(page, 'interact');
	await page.evaluate(() => window.__game!.step(20));
	await page.waitForTimeout(400);
	await page.screenshot({ path: 'docs/pr-media/436/after-barred-seal-answers.png' });
	console.log(JSON.stringify(await answers(page)));
});
