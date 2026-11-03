import { expect, test } from '@playwright/test';
import { bootGame } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** One exit as seen from an arrival spot: its threshold in frame, or its edge arrow showing. */
interface ExitSeen {
	room: string;
	via: string;
	exit: string;
	inFrame: boolean;
	pinned: boolean;
}

test('every exit is on screen or pinned to the edge from every arrival spot (exit markers)', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-markers', 'renderer=none');
	await page.evaluate(() => (window.__game as Any).do('setSettings', { damageTaken: 0 }));

	/** Enter `room` through `via`, let the camera settle, and read every other exit. */
	const look = (room: string, via: string) =>
		page.evaluate(
			async ([room, via]) => {
				const g = window.__game as Any;
				g.do('enterRoom', room, via || undefined);
				await new Promise((r) => setTimeout(r, 400));
				const cam = g.ctx.camera;
				cam.updateMatrixWorld();
				const world = g.world as { doors: { id: string; to: string; blocked: boolean }[] };
				const seen = world.doors
					.filter((d) => !d.blocked && d.id !== via)
					.map((d) => {
						const anchor = g.ctx.scene.getObjectByName(`exit-marker:${d.id}`)?.getObjectByName('exit-anchor');
						const v = anchor ? anchor.getWorldPosition(anchor.position.clone()).project(cam) : null;
						// Inside world/tell-pins' ON_SCREEN box: the band past it shows too little of a threshold to count.
						const inFrame = Boolean(v && v.z < 1 && Math.abs(v.x) <= 0.95 && Math.abs(v.y) <= 0.92);
						const pin = g.ctx.scene.getObjectByName(`exit-pin:${d.id}`) ?? g.ctx.scene.getObjectByName(`tell-pin:${d.id}`);
						return { room, via, exit: d.id, inFrame, pinned: Boolean(pin?.visible), marker: Boolean(anchor) };
					});
				return { seen, doors: world.doors.map((d) => ({ id: d.id, to: d.to })) };
			},
			[room, via] as const,
		);

	// Walk the room graph from the village, arriving through every door of every room.
	const arrivals: [string, string][] = [];
	const visited = new Set<string>();
	const queue = ['village'];
	const results: (ExitSeen & { marker: boolean })[] = [];
	while (queue.length) {
		const room = queue.shift()!;
		if (visited.has(room)) continue;
		visited.add(room);
		const first = await look(room, '');
		for (const d of first.doors) {
			arrivals.push([room, d.id]);
			if (!visited.has(d.to)) queue.push(d.to);
		}
	}
	for (const [room, via] of arrivals) results.push(...(await look(room, via)).seen);

	expect(visited.size).toBeGreaterThanOrEqual(24);
	expect(results.length).toBeGreaterThan(40);
	// Some exits start out of frame, so the arrows are doing real work.
	expect(results.filter((r) => r.pinned && !r.inFrame).length).toBeGreaterThan(20);
	expect(results.filter((r) => !r.marker)).toEqual([]);
	expect(results.filter((r) => !r.inFrame && !r.pinned)).toEqual([]);
	expect(errors).toEqual([]);
});

test('exit markers hide during cinematics, and the door just used gets no arrow', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-markers-cinematic', 'renderer=none');
	const state = () =>
		page.evaluate(() => {
			const g = window.__game as Any;
			const s = g.ctx.scene;
			return { marker: Boolean(s.getObjectByName('exit-marker:south')?.visible), pin: Boolean(s.getObjectByName('exit-pin:south')?.visible), viaPin: Boolean(s.getObjectByName('exit-pin:east')) };
		});
	// well-yard from the village: the south door to the cellar is below the frame.
	await page.evaluate(() => (window.__game as Any).do('enterRoom', 'well-yard', 'east'));
	await expect.poll(state, { timeout: 10_000 }).toEqual({ marker: true, pin: true, viaPin: false });
	await page.evaluate(() => (window.__game as Any).ctx.bus.emit('cinematic:started', { id: 'test' }));
	await expect.poll(state, { timeout: 5_000 }).toEqual({ marker: false, pin: false, viaPin: false });
	await page.evaluate(() => (window.__game as Any).ctx.bus.emit('cinematic:ended', { id: 'test' }));
	await expect.poll(state, { timeout: 5_000 }).toEqual({ marker: true, pin: true, viaPin: false });
	expect(errors).toEqual([]);
});

test("a changed room's door keeps its tell marks uncovered: no exit glow or stones on them (#199)", async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-markers-tells', 'renderer=none');
	const floors = await page.evaluate(() => {
		const g = window.__game as Any;
		const rec = g.ctx.kingdom.room('bramble-path');
		rec.stateId = 'scorched';
		rec.changedInGeneration = 1;
		g.do('enterRoom', 'forest-edge', 'south');
		const count = (door: string) => {
			let n = 0;
			g.ctx.scene.getObjectByName(`exit-marker:${door}`)?.traverse((o: { name: string }) => void (o.name === 'exit-floor' && n++));
			return n;
		};
		const world = g.world as { doors: { id: string; tell: string | null }[] };
		return { east: count('east'), south: count('south'), eastTell: world.doors.find((d) => d.id === 'east')?.tell };
	});
	// The east door leads into the scorched room: its scorch mark is bare. The plain south door keeps its stones.
	expect(floors).toEqual({ east: 0, south: 3, eastTell: 'scorched' });
	expect(errors).toEqual([]);
});
