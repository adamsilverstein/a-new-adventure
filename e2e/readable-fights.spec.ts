import type { Page } from '@playwright/test';
import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer } from 'three';
import { bootGame, expect, test, type GameHook } from './game';

// #610: what a player has to see in a fight stays in sight. Each test draws one frozen moment
// twice, with and without the thing in the way, and counts the pixels that survive it.

type Hook = GameHook & {
	enemies: { kind: string; state: string; x: number; z: number }[];
	guardian: { state: string; kitBody: boolean; x: number; z: number } | null;
	camera: { cut: string[] };
	ctx: {
		renderer: WebGLRenderer;
		scene: Scene;
		camera: Camera;
		time: { speed: number };
		kingdom: { get(): { gift?: unknown } };
		bus: { emit(type: string, payload: unknown): void };
		entities: { player: { object: Object3D; teleport(p: object): void } };
	};
};

/** Puts `window.__sight` in the page: the game's own frame, drawn at once and read back as pixels, with some objects left out. */
async function addSight(page: Page): Promise<void> {
	await page.evaluate(() => {
		const { renderer } = (window.__game as unknown as Hook).ctx;
		const gl = renderer.getContext();
		const draw = (without: Object3D[]): Uint8Array => {
			const was = without.map((o) => o.visible);
			for (const o of without) o.visible = false;
			// The first render's shadows stay, so leaving something out changes only what it covered.
			window.__game!.do('drawFrame');
			renderer.setRenderTarget(null);
			const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
			gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
			without.forEach((o, i) => (o.visible = was[i]!));
			return px;
		};
		const off = (a: Uint8Array, b: Uint8Array, i: number) => Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
		(window as unknown as { __sight: unknown }).__sight = (thing: Object3D, blocker: Object3D) => {
			draw([]);
			renderer.shadowMap.autoUpdate = false;
			const clear = draw([blocker]);
			const gone = draw([blocker, thing]);
			const seen = draw([]);
			const missing = draw([thing]);
			renderer.shadowMap.autoUpdate = true;
			let size = 0;
			let shows = 0;
			let same = 0;
			let red = 0;
			let behind = 0;
			let inner = 0;
			const row = gl.drawingBufferWidth * 4;
			const inside = (i: number) => [4, -4, 8, -8, row, -row, 2 * row, -2 * row].every((d) => off(clear, gone, i + d) >= 24);
			for (let i = 0; i < clear.length; i += 4) {
				if (off(clear, gone, i) < 24) continue;
				size++;
				if (off(seen, missing, i) >= 24) shows++;
				if (inside(i)) {
					inner++;
					if (off(seen, clear, i) < 24) same++;
				}
				if (off(missing, gone, i) < 24) continue;
				behind++;
				if (seen[i]! > 150 && seen[i]! > seen[i + 1]! * 2 && seen[i]! > seen[i + 2]! * 2) red++;
			}
			return { size, shows: shows / size, same: same / inner, red: red / behind };
		};
	});
}

interface Sight {
	/** Pixels of the thing with nothing in the way. */
	size: number;
	/** Share of them it still changes with the blocker there. */
	shows: number;
	/** Share that look just as they do with no blocker, two pixels in from the edge: the edge blends with what is behind. */
	same: number;
	/** Share of those the blocker covers that are a strong red. */
	red: number;
}

test('a rusher winding up behind the keelback shows red through the boat', async ({ page }) => {
	await bootGame(page, 'sight-boat', 'room=toll-house');
	await addSight(page);
	const placed = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.time.speed = 0;
		for (const [hx, tz] of [[0, 1.2], [0.5, 1.2], [-0.5, 1.4], [0.9, 1], [-0.9, 1], [0, 1.6]] as const) {
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: 1 + hx, y: 0, z: 1.1 });
			g.do('spawnEnemy', 'rusher', 1, 3);
			g.do('spawnEnemy', 'tank', 1, 3 + tz);
			for (let i = 0; i < 260; i++) {
				g.step(1);
				g.do('healPlayer', 9);
				const r = g.enemies.find((e) => e.kind === 'rusher');
				const t = g.enemies.find((e) => e.kind === 'tank');
				if (!r || !t) break;
				if (r.state === 'telegraph' && Math.abs(r.x - t.x) < 0.45 && t.z - r.z > 0.7 && t.z - r.z < 1.7) {
					g.step(14);
					return true;
				}
			}
		}
		return false;
	});
	expect(placed).toBe(true);
	// The camera and the views follow on rendered frames.
	await page.waitForTimeout(600);
	const sight = await page.evaluate(() => {
		const { scene } = (window.__game as unknown as Hook).ctx;
		const look = (window as unknown as { __sight(a: Object3D, b: Object3D): Sight }).__sight;
		// Its body and what shows of it, without its ring and shadow.
		return look(scene.getObjectByName('enemy:rusher')!.children[0]!, scene.getObjectByName('enemy:tank')!);
	});
	expect(sight.size).toBeGreaterThan(300);
	expect(sight.shows).toBeGreaterThan(0.85);
	expect(sight.red).toBeGreaterThan(0.5);

	// The heir in front of both: the shape shows through the boat, never through the heir.
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const t = g.enemies.find((e) => e.kind === 'tank')!;
		g.ctx.entities.player.teleport({ x: t.x, y: 0, z: t.z + 0.4 });
	});
	await page.waitForTimeout(600);
	const { over, heir } = await page.evaluate(() => {
		const { scene, entities } = (window.__game as unknown as Hook).ctx;
		const look = (window as unknown as { __sight(a: Object3D, b: Object3D): Sight }).__sight;
		const rusher = scene.getObjectByName('enemy:rusher')!.children[0]!;
		return { over: look(rusher, entities.player.object).size, heir: look(entities.player.object, rusher).same };
	});
	expect(over).toBeGreaterThan(300);
	expect(heir).toBeGreaterThan(0.97);
});

for (const tier of [0, 1, 3]) {
	test(`the heir is drawn clear of the troll, which stays in sight: ${tier ? `a tier ${tier} shield` : 'no shield'}`, async ({ page }) => {
		await bootGame(page, `sight-troll-${tier}`, 'room=ruined-bridge');
		if (tier) {
			await page.evaluate((tier) => {
				const { kingdom, bus } = (window.__game as unknown as Hook).ctx;
				kingdom.get().gift = { tier, left: tier, from: 'Bryn' };
				bus.emit('gift:blocked', { left: tier, position: { x: 0, y: 0, z: 0 } });
			}, tier);
		}
		await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			if (!g.guardian) g.do('spawnGuardian', 'troll', 0, 6);
		});
		await page.waitForFunction(() => (window.__game as unknown as Hook).guardian?.kitBody);
		await addSight(page);
		await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			g.ctx.time.speed = 0;
			for (let i = 0, n = 0; i < 3000 && n < 20; i++) {
				const t = g.guardian!;
				if (t.state === 'sweep-tell') n++;
				else g.ctx.entities.player.teleport({ x: t.x + 0.3, y: 0, z: t.z - 1.9 });
				g.do('healPlayer', 9);
				g.step(1);
			}
		});
		await page.waitForFunction(() => (window.__game as unknown as Hook).camera.cut.some((n) => n.startsWith('kit:troll')));
		await page.waitForTimeout(600);
		const { sight, troll, state, rims, moved, shield } = await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			const heir = g.ctx.entities.player.object;
			const troll = g.ctx.scene.getObjectByName('guardian:troll')!;
			const rims: number[] = [];
			troll.traverse((o) => {
				if (o.name === 'guardian:troll:outline') rims.push(((o as Mesh).material as Material).opacity);
			});
			// The deck, the woods and the walls keep their depth: only the heir's own copies come forward.
			const own = new Set<Material>();
			heir.traverse((o) => void (['heir-over', 'shield-over'].includes(o.name) && own.add((o as Mesh).material as Material)));
			const moved: string[] = [];
			g.ctx.scene.traverse((o) => {
				for (const m of [(o as Mesh).material ?? []].flat() as Material[]) if (!own.has(m) && Math.abs(m.polygonOffsetUnits) > 100) moved.push(o.name || o.type);
			});
			const look = (window as unknown as { __sight(a: Object3D, b: Object3D): Sight }).__sight;
			// The troll with the heir in the scene, against the troll without them.
			return { sight: look(heir, troll), troll: look(troll, heir), state: g.guardian!.state, rims, moved, shield: heir.getObjectByName('shield-over')?.visible ?? false };
		});
		expect(state).toBe('sweep-tell');
		expect(sight.size).toBeGreaterThan(300);
		expect(sight.same).toBeGreaterThan(0.85);
		expect(shield).toBe(tier > 0);
		expect(moved).toEqual([]);
		expect(troll.size).toBeGreaterThan(3000);
		expect(troll.shows).toBeGreaterThan(0.85);
		expect(rims.length).toBeGreaterThan(4);
		expect(rims.every((opacity) => opacity === 1)).toBe(true);
	});
}
