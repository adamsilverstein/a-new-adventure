import { bootGame, expect, test } from './game';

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
				// By hand, not by the clock: a cinematic (which hides pins) runs out, and the camera snaps to the heir.
				// The pins follow two frames later.
				g.step(20);
				for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
				for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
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

test("a changed room's door whose tell leaves the floor bare keeps its exit light and stones (#204)", async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-markers-bare', 'renderer=none');
	const floors = await page.evaluate(() => {
		const g = window.__game as Any;
		for (const [room, state] of [
			['market-street', 'barricaded'],
			['well-yard', 'flooded'],
		]) {
			const rec = g.ctx.kingdom.room(room);
			rec.stateId = state;
			rec.changedInGeneration = 1;
		}
		g.do('enterRoom', 'village');
		const count = (door: string, name: string) => {
			let n = 0;
			g.ctx.scene.getObjectByName(`exit-marker:${door}`)?.traverse((o: { name: string }) => void (o.name === name && n++));
			return n;
		};
		const world = g.world as { doors: { id: string; tell: string | null }[] };
		return {
			north: [world.doors.find((d) => d.id === 'north')?.tell, count('north', 'exit-floor'), count('north', 'exit-arrow')],
			west: [world.doors.find((d) => d.id === 'west')?.tell, count('west', 'exit-floor'), count('west', 'exit-arrow')],
		};
	});
	// Barricaded leaves the threshold bare, so it keeps the light; the flood's water keeps its floor to itself.
	expect(floors).toEqual({ north: ['barricaded', 3, 2], west: ['flooded', 0, 2] });
	expect(errors).toEqual([]);
});

test('walking straight into every exit of every room fires it, and so does standing anywhere on its light (#208)', async ({ page }) => {
	test.setTimeout(240_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-walk', 'renderer=none');
	await page.evaluate(() => (window.__game as Any).do('setSettings', { damageTaken: 0 }));
	const rooms: string[] = await page.evaluate(() => {
		const g = window.__game as Any;
		const seen = new Set<string>();
		const queue = ['village'];
		while (queue.length) {
			const room = queue.shift()!;
			if (seen.has(room)) continue;
			seen.add(room);
			g.do('enterRoom', room);
			for (const d of g.world.doors) queue.push(d.to);
		}
		return [...seen];
	});
	expect(rooms.length).toBeGreaterThanOrEqual(24);

	interface Miss {
		room: string;
		door: string;
		how: string;
	}
	const misses: Miss[] = [];
	let tries = 0;
	for (const room of rooms) {
		const result = await page.evaluate((room) => {
			const g = window.__game as Any;
			g.do('enterRoom', room);
			const doors = (g.world.doors as { id: string; to: string; blocked: boolean }[]).filter((d) => !d.blocked);
			const out: { door: string; how: string; fired: boolean }[] = [];
			/** Wait up to 2 s of game time for the door to take the heir through. */
			const fires = (to: string) => {
				for (let i = 0; i < 120; i++) {
					g.step(1);
					if (g.currentRoom === to) return true;
				}
				return false;
			};
			for (const door of doors) {
				g.do('enterRoom', room);
				// Door-local frame: +z into the room, x along the wall.
				const local = g.ctx.scene.getObjectByName(`door:${door.id}`);
				const p = local.getWorldPosition(local.position.clone());
				const n = local.getWorldDirection(local.position.clone());
				const t = { x: -n.z, z: n.x };
				const spot = (along: number, into: number) => ({ x: p.x + n.x * into + t.x * along, y: 0, z: p.z + n.z * into + t.z * along });
				// Every lit stone and the lit floor's inner corners: standing there takes the heir through.
				const lit: { along: number; into: number }[] = [];
				// No renderer here, so nothing has brought the world matrices up to date.
				g.ctx.scene.updateMatrixWorld(true);
				g.ctx.scene.getObjectByName(`exit-marker:${door.id}`)?.traverse((o: Any) => {
					if (o.name !== 'exit-floor') return;
					o.geometry.computeBoundingBox();
					const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
					for (const [x, z] of [
						[box.min.x + 0.1, box.min.z + 0.1],
						[box.max.x - 0.1, box.min.z + 0.1],
						[box.min.x + 0.1, box.max.z - 0.1],
						[box.max.x - 0.1, box.max.z - 0.1],
					]) {
						const into = (x - p.x) * n.x + (z - p.z) * n.z;
						// The sill outside the wall line is out of reach behind the backstop.
						if (into > 0.45) lit.push({ along: (x - p.x) * t.x + (z - p.z) * t.z, into });
					}
				});
				for (const { along, into } of lit) {
					g.do('enterRoom', room);
					g.ctx.entities.player.teleport(spot(along, into));
					out.push({ door: door.id, how: `stand ${along.toFixed(2)},${into.toFixed(2)}`, fired: fires(door.to) });
				}
				// From 3 m in: straight at the middle, at each edge (pressed to the jamb), and slanting in from either side.
				for (const [from, at] of [
					[0, 0],
					[1.1, 1.1],
					[-1.1, -1.1],
					[1.6, 0],
					[-1.6, 0],
				] as const) {
					g.do('enterRoom', room);
					g.ctx.entities.player.teleport(spot(from, 3));
					g.step(1);
					const len = Math.hypot(3, at - from);
					g.move((-n.x * 3 + t.x * (at - from)) / len, (-n.z * 3 + t.z * (at - from)) / len);
					out.push({ door: door.id, how: `walk ${from}->${at}`, fired: fires(door.to) });
					g.move(0, 0);
				}
			}
			return out;
		}, room);
		tries += result.length;
		misses.push(...result.filter((r) => !r.fired).map((r) => ({ room, door: r.door, how: r.how })));
	}
	expect(tries).toBeGreaterThan(300);
	// Ember hollow's north exit is its bramble gate, shut until the brambles are cut.
	expect(misses.filter((m) => !(m.room === 'ember-hollow' && m.door === 'north'))).toEqual([]);
	expect(errors).toEqual([]);
});

test('a shove back towards the door the heir came in by never throws them out; heading back on purpose does (#231 review)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'exit-rearm', 'renderer=none');
	const room = await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		// In through dash-gap's west door (wall at x=-10), arriving at x=-8.5.
		g.do('enterRoom', 'dash-gap', 'west');
		g.step(1);
		// Knocked back onto the lit threshold with no input: still here.
		g.ctx.entities.player.teleport({ x: -9.3, y: 0, z: 0.4 });
		g.step(30);
		return g.currentRoom;
	});
	expect(room).toBe('dash-gap');
	// Steering back out takes them through.
	const after = await page.evaluate(() => {
		const g = window.__game as Any;
		g.move(-1, 0);
		for (let i = 0; i < 60 && g.currentRoom === 'dash-gap'; i++) g.step(1);
		g.move(0, 0);
		return g.currentRoom;
	});
	expect(after).toBe('pot-corridor');
	expect(errors).toEqual([]);
});
