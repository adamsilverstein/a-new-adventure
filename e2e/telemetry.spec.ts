import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

interface RunLike {
	sessionRun: number;
	generation: number;
	cause: string | null;
	firstInputMs: number | null;
	sincePreviousDeathMs: number | null;
	death: { roomId: string; coinsCarried: number } | null;
	counts: { smashes: number; dashes: number };
	rooms: { roomId: string }[];
}
interface ExportLike {
	schema: string;
	version: number;
	sessions: { sessionId: string; runCount: number; runs: RunLike[]; gate: { continuePressed: boolean; endedWithoutContinue: boolean; secondRunStarted: boolean; secondRunEngaged: boolean; secondRunRoomsEntered: number; deathToSecondRunInputMs: number | null } }[];
}

const telemetry = (page: Page) => page.evaluate(() => (window.__game as unknown as { telemetry: ExportLike }).telemetry);

async function smashPot(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => window.__game!.events.includes('breakable:smashed'));
}

test('records a run, the death and an engaged run 2', async ({ page }) => {
	await bootGame(page, 'telemetry-runs', 'renderer=none');
	await smashPot(page);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	type Hook = { awaitingContinue?: number | null; telemetry: ExportLike; emit(t: string, p: object): void };
	// generation/ waits for "Continue as <heir>"; scaffold's stub starts run 2 on its own.
	await page.waitForFunction(
		() => {
			const g = window.__game as unknown as Hook;
			return (g.awaitingContinue ?? null) !== null || g.telemetry.sessions.at(-1)!.runs.length === 2;
		},
		undefined,
		{ timeout: 10_000 },
	);
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		if ((g.awaitingContinue ?? null) !== null) window.__game!.do('continueRun');
		else g.emit('run:continue', { generation: 2 });
	});
	await page.waitForFunction(() => (window.__game as unknown as Hook).telemetry.sessions.at(-1)!.runs.length === 2);
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction(() => (window.__game as unknown as { telemetry: ExportLike }).telemetry.sessions.at(-1)!.runs[1]!.firstInputMs !== null);
	await page.evaluate(() => window.__game!.move(0, 0));
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	await page.waitForFunction(() => window.__game?.currentRoom === 'pot-corridor');

	const data = await telemetry(page);
	expect(data.schema).toBe('ana-telemetry');
	const session = data.sessions.at(-1)!;
	const [run1, run2] = session.runs;
	expect(run1).toMatchObject({ sessionRun: 1, generation: 1, cause: 'died' });
	expect(run1!.counts.smashes).toBeGreaterThanOrEqual(1);
	expect(run1!.death?.roomId).toBe('village');
	expect(run1!.rooms[0]?.roomId).toBe('village');
	expect(run2).toMatchObject({ sessionRun: 2, generation: 2 });
	expect(run2!.sincePreviousDeathMs).toBeGreaterThan(0);
	expect(session.gate).toMatchObject({ continuePressed: true, endedWithoutContinue: false, secondRunStarted: true, secondRunEngaged: true, secondRunRoomsEntered: 1 });
	expect(session.gate.deathToSecondRunInputMs).toBeGreaterThan(0);
});

test('persists to localStorage across reloads', async ({ page }) => {
	await bootGame(page, 'telemetry-persist', 'renderer=none');
	await page.evaluate(() => window.__game!.do('saveTelemetry'));
	const first = (await telemetry(page)).sessions.at(-1)!.sessionId;
	const stored = await page.evaluate(() => localStorage.getItem('ana:telemetry'));
	expect(stored).toContain(first);

	await page.reload();
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const ids = (await telemetry(page)).sessions.map((s) => s.sessionId);
	expect(ids).toContain(first);
	expect(ids.at(-1)).not.toBe(first);
});

test('F8 and the telemetry:export event download a JSON file', async ({ page }) => {
	await bootGame(page, 'telemetry-download', 'renderer=none');
	const byKey = page.waitForEvent('download');
	await page.keyboard.press('F8');
	const download = await byKey;
	expect(download.suggestedFilename()).toMatch(/^ana-telemetry-.*\.json$/);
	const data = JSON.parse(await readFile((await download.path())!, 'utf8')) as ExportLike;
	expect(data).toMatchObject({ schema: 'ana-telemetry', version: 2 });
	expect(data.sessions.at(-1)!.runs.length).toBeGreaterThanOrEqual(1);
	await expect(page.locator('.telemetry-toast')).toBeVisible();

	const byEvent = page.waitForEvent('download');
	await page.evaluate(() => (window.__game as unknown as { emit(t: string, p: object): void }).emit('telemetry:export', { format: 'download' }));
	expect((await byEvent).suggestedFilename()).toMatch(/\.json$/);
});

test('Shift+F8 copies the export to the clipboard', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await bootGame(page, 'telemetry-copy', 'renderer=none');
	await page.keyboard.press('Shift+F8');
	await expect(page.locator('.telemetry-toast')).toHaveText(/copied/i);
	const text = await page.evaluate(() => navigator.clipboard.readText());
	expect((JSON.parse(text) as ExportLike).schema).toBe('ana-telemetry');
});

test('records route picks at forks and fights skipped (#16)', async ({ page }) => {
	await bootGame(page, 'telemetry-choices', 'renderer=none');
	type Decisions = { routes: { roomId: string; toRoomId: string }[]; skipped: { roomId: string; enemiesLeft: number }[] };
	type Hook = { telemetry: { sessions: { runs: { decisions: Decisions }[]; gate: { routePicksPerRun: number; fightsSkippedPerRun: number; choicesPerRun: number } }[] } };
	// The village has three doors: leaving it is a pick. Leaving the well yard with enemies alive is a skipped fight.
	await page.evaluate(() => window.__game!.do('enterRoom', 'well-yard'));
	await page.waitForFunction(() => window.__game?.currentRoom === 'well-yard');
	await page.evaluate(() => window.__game!.do('spawnEnemy', 'rusher', 4, 4));
	await page.evaluate(() => window.__game!.do('enterRoom', 'cellar'));
	await page.waitForFunction(() => window.__game?.currentRoom === 'cellar');

	const session = await page.evaluate(() => (window.__game as unknown as Hook).telemetry.sessions.at(-1)!);
	const decisions = session.runs.at(-1)!.decisions;
	expect(decisions.routes).toEqual([
		expect.objectContaining({ roomId: 'village', toRoomId: 'well-yard' }),
		expect.objectContaining({ roomId: 'well-yard', toRoomId: 'cellar' }),
	]);
	// The yard's own enemies plus the one spawned here.
	expect(decisions.skipped).toEqual([expect.objectContaining({ roomId: 'well-yard' })]);
	expect(decisions.skipped[0]!.enemiesLeft).toBeGreaterThanOrEqual(1);
	expect(session.gate).toMatchObject({ routePicksPerRun: 2, fightsSkippedPerRun: 1 });
});
