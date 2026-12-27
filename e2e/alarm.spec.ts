import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

interface Node {
	name: string;
	visible: boolean;
	children: Node[];
	getObjectByName(name: string): Node | undefined;
}

type AlarmHook = GameHook & {
	enemies: { id: string; x: number; z: number; state: string }[];
	ctx: {
		time: { speed: number };
		scene: Node;
		bus: { on(e: string, fn: (p: { id: string }) => void): () => void };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void }; position: { x: number; z: number } } };
	};
};

/** Stand beside `spawn`, hit it once, and step the game by hand: who heard, in which order, and at which step. */
const hitOne = (page: Page, room: string, spawn: string) =>
	page.evaluate(
		([room, spawn]) => {
			const g = window.__game as unknown as AlarmHook;
			g.do('enterRoom', room!);
			g.ctx.time.speed = 0;
			// Past the fade-in.
			g.step(50);
			const heard: { id: string; step: number }[] = [];
			let step = 0;
			let hitAt = -1;
			const offs = [g.ctx.bus.on('enemy:alarmed', (p) => heard.push({ id: p.id, step })), g.ctx.bus.on('enemy:hit', () => (hitAt = hitAt < 0 ? step : hitAt))];
			const foe = g.enemies.find((e) => e.id === `${room}:${spawn}`)!;
			g.ctx.entities.player.teleport({ x: foe.x, y: 0, z: foe.z + 1.2 });
			g.ctx.entities.player.facing.set(0, 0, -1);
			g.press('attack', true);
			for (; step < 180; step++) {
				g.step(1);
				if (step === 0) g.press('attack', false);
			}
			offs.forEach((off) => off());
			g.ctx.time.speed = 1;
			return { hitAt, heard };
		},
		[room, spawn],
	);

test('a hit wakes the neighbour, after the one that was hit', async ({ page }) => {
	await bootGame(page, 'alarm-wakes');
	const { hitAt, heard } = await hitOne(page, 'mushroom-ring', 'ring-rusher-2');
	expect(hitAt).toBeGreaterThanOrEqual(0);
	expect(heard.map((h) => h.id)).toContain('mushroom-ring:ring-rusher-1');
	expect(heard[0]!.step).toBeGreaterThan(hitAt);
});

test("a new family's first forest rooms stay quiet", async ({ page }) => {
	await bootGame(page, 'alarm-quiet');
	const { hitAt, heard } = await hitOne(page, 'woodcutter-camp', 'camp-rusher-1');
	expect(hitAt).toBeGreaterThanOrEqual(0);
	expect(heard).toEqual([]);
});

test('whoever hears shows a mark, and it goes away', async ({ page }) => {
	await bootGame(page, 'alarm-mark');
	const shown = () => page.evaluate(() => (window.__game as unknown as AlarmHook).ctx.scene.getObjectByName('enemy:alarm-marks')!.children.filter((m) => m.visible).length);
	// Stepped by hand until it shows: at a slow runner's frame rate, looking on from outside can miss it.
	const seen = await page.evaluate(() => {
		const g = window.__game as unknown as AlarmHook;
		// The fight stands still between steps, so nobody else cries out while the mark runs its time.
		g.ctx.time.speed = 0;
		g.do('enterRoom', 'mushroom-ring');
		g.step(50);
		const foe = g.enemies.find((e) => e.id === 'mushroom-ring:ring-rusher-2')!;
		g.ctx.entities.player.teleport({ x: foe.x, y: 0, z: foe.z + 1.2 });
		g.ctx.entities.player.facing.set(0, 0, -1);
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		const marks = g.ctx.scene.getObjectByName('enemy:alarm-marks')!.children;
		for (let i = 0; i < 120 && !marks.some((m) => m.visible); i++) g.step(1);
		return marks.filter((m) => m.visible).length;
	});
	expect(seen).toBeGreaterThan(0);
	// 0.75 s, in drawn frames of a quarter second at most: a slow runner may need far longer for them than the usual five seconds.
	await expect.poll(shown, { timeout: 30_000 }).toBe(0);
});
