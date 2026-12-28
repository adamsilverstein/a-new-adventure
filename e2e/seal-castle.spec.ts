import type { Page } from '@playwright/test';
import { bootGame, expect, type GameHook, noPixels, test } from './game';

// The castle at the river seal, and a lantern for every heir who came this far (#835), in the real room.

type Hook = GameHook & {
	sealLanterns: number[] | null;
	ctx: {
		camera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } };
		scene: { getObjectByName(name: string): { visible: boolean } | undefined };
		entities: { player: { position: { x: number; y: number; z: number }; teleport(p: object): void } };
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, unknown>; guardians: Record<string, unknown>; systems: Record<string, unknown> }) => void): void };
	};
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

test.beforeEach(({ page }) => noPixels(page));

/** Into the river seal over the bridge, once the river's pieces are there. */
async function arrive(page: Page): Promise<void> {
	await page.waitForFunction(() => (window.__game as unknown as { riverKitLoaded: boolean }).riverKitLoaded);
	await game(page, (g) => void g.do('enterRoom', 'river-seal', 'south'));
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.scene.getObjectByName('castle:card') !== undefined);
}

test('an older save lights a lantern for each heir known to have come, and the living heir adds theirs for good', async ({ page }) => {
	await bootGame(page, 'seal-castle-old');
	await game(page, (g) =>
		g.ctx.kingdom.update((s) => {
			s.generation = 5;
			s.rooms['river-seal'] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
			s.guardians.troll = { met: [2, 3], fought: 0, spared: 1, slain: 0, paid: 1, gifted: true, lastOutcome: 'paid', disposition: 'friendly', deeds: [{ generation: 2, heirName: 'A', outcome: 'spared' }, { generation: 3, heirName: 'B', outcome: 'paid' }] };
		}),
	);
	await arrive(page);
	expect(await game(page, (g) => g.sealLanterns)).toEqual([1, 1, 0]);
	// The way out stays marked in this room's own framing.
	expect(await game(page, (g) => g.ctx.scene.getObjectByName('exit-marker:south')?.visible)).toBe(true);

	// Their own stands third: first on the left of the second pair.
	await game(page, (g) => g.ctx.entities.player.teleport({ x: -0.4, y: 0, z: 2.6 }));
	await page.waitForFunction(() => (window.__game as unknown as Hook).sealLanterns?.[2] === 1);
	await game(page, (g) => void g.do('enterRoom', 'old-ford', 'north'));
	await game(page, (g) => void g.do('enterRoom', 'river-seal', 'west'));
	expect(await game(page, (g) => g.sealLanterns)).toEqual([1, 1, 1]);
});

test('the castle takes the colour of the air on every visit, under reduced motion too', async ({ page }) => {
	await bootGame(page, 'seal-castle-air');
	await game(page, (g) => void g.do('setSettings', { reducedMotion: 'on' }));
	const colours = () =>
		game(page, (g) => {
			g.step(5);
			const card = g.ctx.scene.getObjectByName('castle:card') as unknown as { geometry: { attributes: { color: { array: ArrayLike<number> } } } };
			return Math.round(Array.from(card.geometry.attributes.color.array).reduce((a, b) => a + b, 0) * 10) / 10;
		});
	await arrive(page);
	const first = await colours();
	await game(page, (g) => void g.do('enterRoom', 'ruined-bridge', 'north'));
	await arrive(page);
	expect(await colours()).toBe(first);
});

for (const size of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
	test.describe(`at ${size.width}x${size.height}`, () => {
		test.use({ viewport: size, hasTouch: true, isMobile: true });

		test('the first-run controls leave the heir in the clear as they walk in', async ({ page }) => {
			await bootGame(page, `seal-castle-${size.width}`);
			await arrive(page);
			await expect(page.locator('.hud-teach')).toBeVisible();
			const panel = () => page.locator('.hud-teach').boundingBox().then((b) => b!.y);
			const feet = () =>
				game(page, (g) => {
					const { x, z } = g.ctx.entities.player.position;
					const [V, P] = [g.ctx.camera.matrixWorldInverse.elements, g.ctx.camera.projectionMatrix.elements];
					const mul = (m: number[], v: number[]) => [0, 1, 2, 3].map((r) => m[r]! * v[0]! + m[r + 4]! * v[1]! + m[r + 8]! * v[2]! + m[r + 12]! * v[3]!);
					const c = mul(P, mul(V, [x, 0, z, 1]));
					return ((1 - c[1]! / c[3]!) / 2) * innerHeight;
				});
			await expect.poll(async () => (await panel()) - (await feet())).toBeGreaterThan(0);
		});
	});
}
