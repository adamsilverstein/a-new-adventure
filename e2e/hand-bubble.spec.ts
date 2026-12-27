import { bootGame, expect, test } from './game';

interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}
interface Item {
	id: string;
	enabled(): boolean;
	position(): { x: number; z: number };
}
interface Hook {
	do(action: string, ...args: unknown[]): unknown;
	step(n: number): void;
	move(x: number, y: number): void;
	emit(type: string, payload: unknown): void;
	playerPosition: { x: number; z: number };
	cinematic: string | null;
	hud: { interact: string | null; bodies: Box[] };
	ctx: {
		time: { speed: number };
		kingdom: { room(id: string): { stateId: string }; slice<T>(key: string, init: () => T): { resolved: Record<string, unknown> } };
		entities: {
			player: { teleport(p: { x: number; y: number; z: number }): void };
			interactables: { all(): Item[]; add(i: unknown): () => void };
			damageables: { all(): { kind: string; health: number; awake?(): boolean }[] };
		};
	};
}

const SIZES = [
	{ width: 1280, height: 720 },
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
];

test('the key over a door or a chest is never on the heir, and goes while anyone in the room is up (#703)', async ({ page }) => {
	await bootGame(page, 'hand-bubble-fight', 'renderer=none');
	for (const view of SIZES) {
		await page.setViewportSize(view);
		const out = await page.evaluate(async () => {
			const g = window.__game as unknown as Hook;
			const frames = async (n: number) => {
				for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
			};
			g.do('enterRoom', 'forest-edge');
			g.do('clearEnemies');
			g.ctx.time.speed = 0;
			const door = g.ctx.entities.interactables.all().find((i) => i.id === 'forest-edge:door:shortcut')!.position();
			const onHeir: string[] = [];
			// All round the barred north door, as near as the heir gets.
			for (const [dx, dz] of [[0, 0], [0, 0.5], [0, 1], [0.6, 0.4], [-0.6, 0.4], [1, 0.8], [-1, 0.8]] as const) {
				g.ctx.entities.player.teleport({ x: door.x + dx, y: 0, z: door.z + dz });
				g.step(30);
				// The camera settles too.
				await frames(15);
				const c = document.querySelector('#hud-interact')!.getBoundingClientRect();
				const heir = g.hud.bodies[0]!;
				if (!g.hud.interact || (c.left < heir.right && heir.left < c.right && c.top < heir.bottom && heir.top < c.bottom)) onHeir.push(`${dx},${dz}: ${g.hud.interact}`);
			}
			const quiet = g.hud.interact;
			g.do('spawnEnemy', 'rusher', door.x + 3, door.z + 2.5);
			const foe = () => g.ctx.entities.damageables.all().find((d) => d.kind === 'enemy')!;
			for (let i = 0; i < 200 && !foe().awake!(); i++) g.step(1);
			await frames(3);
			const [awake, fight] = [foe().awake!(), g.hud.interact];
			g.do('clearEnemies');
			await frames(3);
			const after = g.hud.interact;
			g.ctx.time.speed = 1;
			return { onHeir, quiet, awake, fight, after };
		});
		expect(out, `at ${view.width}x${view.height}`).toEqual({ onHeir: [], quiet: expect.stringContaining('E'), awake: true, fight: null, after: out.quiet });
	}
});

test('the key stays while the river ebbs, when the wreck can be opened, and goes for an ambush (#703)', async ({ page }) => {
	await bootGame(page, 'hand-bubble-ebb', 'renderer=none');
	const out = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook;
		const seen = async () => {
			for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
			return g.hud.interact;
		};
		g.do('enterRoom', 'forest-edge');
		g.do('clearEnemies');
		g.ctx.time.speed = 0;
		const door = g.ctx.entities.interactables.all().find((i) => i.id === 'forest-edge:door:shortcut')!.position();
		g.ctx.entities.player.teleport({ x: door.x, y: 0, z: door.z + 1 });
		g.step(30);
		const quiet = await seen();
		const during: Record<string, string | null> = {};
		for (const event of ['ebb', 'ambush']) {
			g.emit('surprise:warned', { event, roomId: 'forest-edge', seconds: 1.5 });
			during[event] = await seen();
			g.emit('surprise:called-off', { event, roomId: 'forest-edge' });
		}
		return { quiet, during, after: await seen() };
	});
	expect(out.quiet).toContain('E');
	expect(out).toEqual({ quiet: out.quiet, during: { ebb: out.quiet, ambush: null }, after: out.quiet });
});

test('an heir beside the overgrown glade\'s chest is never wedged (#705)', async ({ page }) => {
	await bootGame(page, 'glade-chest', 'renderer=none');
	const stuck = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('setSettings', { damageTaken: 0 });
		g.ctx.kingdom.room('guardian-glade').stateId = 'overgrown';
		// The stag is gone, so nothing but the ground holds the heir.
		g.ctx.kingdom.slice('guardian', () => ({ resolved: {}, fought: {} })).resolved['old-stag'] = { generation: 1, outcome: 'slain' };
		g.do('enterRoom', 'guardian-glade');
		g.do('clearEnemies');
		for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
		const chest = g.ctx.entities.interactables.all().find((i) => i.id.includes('thicket-cache'))!.position();
		const out: string[] = [];
		// Pressed up against the chest from all round it, then away at each slant: one side of whatever is in the way lets the heir slide.
		for (let a = 0; a < 16; a++) {
			const [ax, az] = [Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)];
			for (const [mx, mz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
				g.ctx.entities.player.teleport({ x: chest.x + ax * 1.15, y: 0, z: chest.z + az * 1.0 });
				g.move(-ax, -az);
				g.step(15);
				const from = { ...g.playerPosition };
				g.move(mx * Math.SQRT1_2, mz * Math.SQRT1_2);
				g.step(60);
				const p = g.playerPosition;
				if (Math.hypot(p.x - from.x, p.z - from.z) < 0.5) out.push(`from ${from.x.toFixed(2)},${from.z.toFixed(2)} towards ${mx},${mz}`);
			}
		}
		g.move(0, 0);
		return out;
	});
	expect(stuck).toEqual([]);
});
