import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { RIVER_ROOMS } from '../src/systems/world/rooms/river';
import { bootGame } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Names of the objects in the current room group, for checking which kit pieces it was built from. */
const built = (id: string) =>
	`(() => { const g = window.__game; g.do('enterRoom', '${id}'); const names = []; g.ctx.scene.getObjectByName('room:${id}').traverse((o) => names.push(o.name)); return { world: g.world, names }; })()`;

test('every river room builds from the river kit, over the same colliders', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-kit-build', 'renderer=none');
	// The kit loads after the run starts, never in the first load.
	await page.waitForFunction(() => (window.__game as Any).riverKitLoaded === true);
	for (const room of RIVER_ROOMS) {
		const { world, names } = (await page.evaluate(built(room.id))) as { world: Any; names: string[] };
		expect(world.room).toBe(room.id);
		expect(world.riverKit, room.id).toBe(true);
		const wet = room.states.base.blocks.some((b) => b.kind === 'gap' || b.kind === 'water' || b.kind === 'plank');
		if (wet) expect(names.filter((n) => n === 'water').length, `${room.id} water`).toBeGreaterThan(0);
		// Gaps keep their colliders' holes: the same falls as before, now over water instead of a black pit.
		expect(world.gaps.length, room.id).toBe(room.states.base.blocks.filter((b) => b.kind === 'gap').length);
		expect(names.includes('pit'), `${room.id} pit`).toBe(false);
		// Every plank is still a whole, breakable plank under its own id.
		expect([...world.planks].sort(), room.id).toEqual(room.states.base.blocks.filter((b) => b.kind === 'plank').map((b) => b.id).sort());
	}
	expect(errors).toEqual([]);
});

test('the set pieces: the broken bridge, its weak planks, the toll post and the mill', async ({ page }) => {
	await bootGame(page, 'river-kit-pieces', 'renderer=none');
	await page.waitForFunction(() => (window.__game as Any).riverKitLoaded === true);
	const bridge = (await page.evaluate(built('ruined-bridge'))) as { names: string[] };
	expect(bridge.names).toContain('bridge:broken');
	expect(bridge.names).toContain('toll-post:toll-post');
	expect(bridge.names).toContain('kit:deck-plank-weak');
	// Props whose ids start with kit words stay what they are.
	const gate = (await page.evaluate(built('willow-gate'))) as { names: string[] };
	expect(gate.names).toContain('chest:willow-chest');
	const reeds = (await page.evaluate(built('reed-shallows'))) as { names: string[] };
	expect(reeds.names).toContain('breakable:reed-pot-1');
	expect(reeds.names).toContain('chest:reed-chest');
	const mill = (await page.evaluate(built('mill-race'))) as { names: string[] };
	expect(mill.names).toContain('chest:mill-chest');
	expect(mill.names).toContain('kit:mill');
	expect(mill.names).toContain('wheel');
});

test('the bridge falls with the troll', async ({ page }) => {
	await bootGame(page, 'river-kit-bridge', 'renderer=none');
	await page.waitForFunction(() => (window.__game as Any).riverKitLoaded === true);
	// ruined-bridge's own states are W2-03's (#277); until they land, the state id alone picks the condition.
	// (A mended state with base's holes still in its deck draws broken, so no drop hides under new boards: river.test.ts.)
	for (const state of ['fallen']) {
		const names = await page.evaluate((state) => {
			const g = window.__game as Any;
			Object.assign(g.ctx.kingdom.room('ruined-bridge'), { stateId: state, changedInGeneration: 1 });
			g.do('enterRoom', 'ruined-bridge');
			const out: string[] = [];
			g.ctx.scene.getObjectByName('room:ruined-bridge').traverse((o: Any) => out.push(o.name));
			return out;
		}, state);
		expect(names, state).toContain(`bridge:${state}`);
	}
});

test('a slam still breaks a weak plank on the river bridge, and it is a gap after', async ({ page }) => {
	await bootGame(page, 'river-kit-plank', 'room=ruined-bridge&renderer=none');
	await page.waitForFunction(() => (window.__game as Any).world?.riverKit === true);
	const after = await page.evaluate(() => {
		const g = window.__game as Any;
		g.emit('block:break', { roomId: 'ruined-bridge', blockId: 'plank-2', cause: 'troll-slam' });
		return { planks: g.world.planks as string[], gaps: (g.world.gaps as unknown[]).length };
	});
	expect(after.planks).toEqual(['plank-1']);
	expect(after.gaps).toBe(2);
});

/** PR media (#284): `PR_MEDIA=1 npx playwright test river-kit -g media` shoots the bridge mid-deck and fallen. */
test('media: the bridge up close', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	const shoot = async (room: string, at: { x: number; z: number }, file: string, state = 'base') => {
		await bootGame(page, `river-kit-media-${file}`, `room=${room}`);
		await page.waitForFunction(() => (window.__game as Any).world?.riverKit === true);
		await page.evaluate(
			({ room, at, state }) => {
				const g = window.__game as Any;
				g.do('setSettings', { damageTaken: 0 });
				if (state !== 'base') {
					Object.assign(g.ctx.kingdom.room(room), { stateId: state, changedInGeneration: 1 });
					// The bridge fell because the troll was slain: no troll on the deck.
					if (state === 'fallen') g.ctx.kingdom.update((k: Any) => (k.guardians.troll = { ...k.guardians.troll, slain: 1 }));
					g.do('reloadRoom');
				}
				g.ctx.entities.player.teleport({ x: at.x, y: 0, z: at.z });
			},
			{ room, at, state },
		);
		await page.waitForTimeout(1500);
		await page.evaluate(() => ((window.__game as Any).ctx.time.speed = 0));
		mkdirSync('docs/pr-media/284', { recursive: true });
		await page.screenshot({ path: `docs/pr-media/284/${file}.png` });
	};
	await shoot('ruined-bridge', { x: 1.5, z: -0.5 }, 'bridge-deck');
	await shoot('ruined-bridge', { x: 0, z: 6 }, 'bridge-fallen', 'fallen');
});
