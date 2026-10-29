import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type Room = { stateId: string; changedInGeneration: number };
type GenHook = {
	kingdom: { rooms: Record<string, Room>; inheritedChest: { opened: boolean; note: { text: string; author: string } | null }; history: unknown[] };
	changeableRooms: string[];
	world?: { doors: { to: string; tell: unknown }[] };
	heir: string;
	ctx: {
		entities: {
			player: { teleport(p: object): void };
			interactables: { all(): { id: string; position(): { x: number; z: number } }[] };
		};
	};
};
/** Run a snippet against the live game with `g` = window.__game. */
const gen = <T>(page: Page, fn: (g: GenHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

async function openInheritedChest(page: Page): Promise<void> {
	await gen(page, (g) => {
		const chest = g.ctx.entities.interactables.all().find((i) => i.id.endsWith('inherited-chest'))!;
		const { x, z } = chest.position();
		g.ctx.entities.player.teleport({ x: x + 0.8, y: 0, z });
	});
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	await page.waitForFunction(() => window.__game!.events.includes('note:shown'));
}

/** Wait for the handoff, then press "Continue as <heir>" the way hud/ does, unless hud/ already did (skipIntro). */
async function continueAsNextHeir(page: Page): Promise<void> {
	const runAfterDeath = () => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died');
	const waiting = () => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue === 2;
	await page.waitForFunction(
		`window.__game?.generation === 2 && ((${waiting.toString()})() || (${runAfterDeath.toString()})())`,
		undefined,
		{ timeout: 10_000 },
	);
	if (await page.evaluate(`(${waiting.toString()})()`)) {
		// No run starts until the player chooses to continue.
		expect(await page.evaluate(`(${runAfterDeath.toString()})()`)).toBe(false);
		await page.evaluate(() => window.__game!.do('continueRun'));
	}
	await page.waitForFunction(runAfterDeath);
}

/** hud/ (#43) renders the note; before it merges, check the note the chest handed over. */
async function expectNote(page: Page, text: string): Promise<void> {
	expect((await gen(page, (g) => g.kingdom.inheritedChest.note))?.text).toContain(text);
	if (await page.locator('.hud-note').count()) await expect(page.locator('.hud-note')).toContainText(text);
}

test('the first heir finds the founder\'s gauntlets and note', async ({ page }) => {
	await bootGame(page, 'gen-founder');
	await openInheritedChest(page);
	expect(await page.evaluate(() => window.__game!.events)).toContain('item:granted');
	await expectNote(page, 'gauntlets');
});

test('dying hands the sword to a new heir and the kingdom visibly changes', async ({ page }) => {
	test.slow();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'gen-death');
	const firstHeir = await page.evaluate(() => window.__game!.heir);

	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor', 'west'));
	// Time the handoff in the page, so Playwright round-trips under load don't count.
	await page.evaluate(() => {
		const g = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; handoffMs?: number };
		let diedAt = 0;
		g.bus.on('player:died', () => (diedAt = performance.now()));
		g.bus.on('generation:started', () => (g.handoffMs = performance.now() - diedAt));
	});
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await continueAsNextHeir(page);
	expect(await page.evaluate(() => (window.__game as unknown as { handoffMs: number }).handoffMs)).toBeLessThan(10_000);
	expect(await page.evaluate(() => window.__game!.heir)).not.toBe(firstHeir);
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('village');

	const candidates = await gen(page, (g) => g.changeableRooms);
	test.skip(candidates.length === 0, 'No room variants in this build yet (world/ #38 adds them)');

	const changed = await gen(page, (g) => Object.entries(g.kingdom.rooms).filter(([, r]) => r.changedInGeneration === 2 && r.stateId !== 'base'));
	expect(changed.length).toBeGreaterThanOrEqual(Math.min(2, candidates.length));
	expect(changed.length).toBeLessThanOrEqual(3);
	// The heir died in the pot corridor, so it is one of the rooms that remembers.
	if (candidates.includes('pot-corridor')) expect(changed.map(([id]) => id)).toContain('pot-corridor');

	// Every change is visible from the village: a tell on the door leading to it.
	const doors = await gen(page, (g) => g.world?.doors ?? null);
	if (doors) {
		for (const door of doors.filter((d) => changed.some(([id]) => id === d.to))) expect(door.tell).toBeTruthy();
	}

	// The note from the fallen heir says where they fell.
	await openInheritedChest(page);
	await expectNote(page, 'I fell in the pot corridor');
	const note = await gen(page, (g) => g.kingdom.inheritedChest.note);
	expect(note?.author).toBe(firstHeir);

	// Walking into a changed room builds its new state.
	const [roomId, room] = changed[0]!;
	await page.evaluate((id) => window.__game!.do('enterRoom', id), roomId);
	expect(await page.evaluate(() => window.__game!.roomState)).toBe(room.stateId);
	expect(errors).toEqual([]);
});

test('the change survives a reload: one kingdom, no rerolls', async ({ page }) => {
	await bootGame(page, 'gen-reload');
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await continueAsNextHeir(page);
	const before = await gen(page, (g) => ({ rooms: g.kingdom.rooms, heir: g.heir }));
	await page.goto('/?seed=1&skipIntro=1&kingdom=gen-reload');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await gen(page, (g) => ({ rooms: g.kingdom.rooms, heir: g.heir }));
	expect(after.heir).toBe(before.heir);
	for (const [id, r] of Object.entries(before.rooms)) expect(after.rooms[id]?.stateId).toBe(r.stateId);
	expect(await page.evaluate(() => window.__game!.generation)).toBe(2);
});

/** Record every room:changed payload in the page, from now on. */
async function recordRoomChanges(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as unknown as { bus: { on(type: string, fn: (p: unknown) => void): void }; roomChanges?: unknown[] };
		g.roomChanges = [];
		g.bus.on('room:changed', (p) => g.roomChanges!.push(p));
	});
}

type RoomChanged = { roomId: string; from: string; to: string; generation: number; reason: string };
const roomChanges = (page: Page) => page.evaluate(() => (window.__game as unknown as { roomChanges: RoomChanged[] }).roomChanges);

/** Die in `roomId`, then press continue for `generation` once the handoff is ready. */
async function dieIn(page: Page, roomId: string, generation: number): Promise<void> {
	await page.evaluate((id) => window.__game!.do('enterRoom', id), roomId);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction((n) => window.__game!.generation === n, generation, { timeout: 20_000 });
	if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue !== null)) {
		await page.evaluate(() => window.__game!.do('continueRun'));
	}
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));
}

/** The tell on `neighbour`'s door into `roomId`, after walking into `neighbour`. */
async function tellInto(page: Page, neighbour: string, roomId: string): Promise<unknown> {
	await page.evaluate((id) => window.__game!.do('enterRoom', id), neighbour);
	const doors = await gen(page, (g) => g.world?.doors ?? []);
	return doors.find((d) => d.to === roomId)?.tell ?? null;
}

// The death room, and a room with a door into it to read the tell from.
for (const [roomId, neighbour] of [
	['pot-corridor', 'village'],
	['forest-edge', 'back-alley'],
] as const) {
	test(`dying in ${roomId} changes it: room:changed fires and the door into it shows the tell`, async ({ page }) => {
		test.slow();
		await bootGame(page, `gen-tell-${roomId}`);
		const candidates = await gen(page, (g) => g.changeableRooms);
		// TODO(#61/#62): forest-edge runs once the forest states land.
		test.skip(!candidates.includes(roomId), `${roomId} has no generational states in this build yet`);
		await recordRoomChanges(page);
		await dieIn(page, roomId, 2);
		const changed = (await roomChanges(page)).find((c) => c.roomId === roomId);
		expect(changed).toMatchObject({ roomId, from: 'base', generation: 2, reason: 'died' });
		expect(await tellInto(page, neighbour, roomId)).toBeTruthy();
	});
}

test('a changed room changes again for the next heir, with a new tell', async ({ page }) => {
	test.slow();
	await bootGame(page, 'gen-chain');
	await recordRoomChanges(page);
	await dieIn(page, 'pot-corridor', 2);
	expect(await tellInto(page, 'village', 'pot-corridor')).toBe('collapsed-floor');
	await dieIn(page, 'pot-corridor', 3);
	const corridor = (await roomChanges(page)).filter((c) => c.roomId === 'pot-corridor');
	expect(corridor.map((c) => [c.from, c.to, c.generation])).toEqual([
		['base', 'collapsed', 2],
		['collapsed', 'bridged', 3],
	]);
	expect(await tellInto(page, 'village', 'pot-corridor')).toBe('cleared');
	const history = await gen(page, (g) => g.kingdom.history as { changes?: { roomId: string; to: string }[] }[]);
	expect(history.map((h) => h.changes?.find((c) => c.roomId === 'pot-corridor')?.to)).toEqual(['collapsed', 'bridged']);
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('bridged');
});
