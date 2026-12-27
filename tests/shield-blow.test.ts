import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { type Mesh, type MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { createCombatSystem } from '../src/systems/combat';
import { HURT_IFRAMES } from '../src/systems/combat/rules';
import { createPlayerSystem } from '../src/systems/player';

const DT = 1 / 60;

/** The real heir and the real combat rules, with a shield that has `left` blows in it. */
async function setup(left: number) {
	const bus = new EventBus<GameEvents>();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'shield-test', 1);
	kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 2, left, from: 'Bryn' }));
	const time = { inHitStop: false, elapsed: 0, slow: 1 };
	const scene = new Scene();
	const ctx = {
		scene, bus, kingdom, time,
		camera: new PerspectiveCamera(),
		physics: await createPhysics(),
		run: newRunState(),
		entities: new Entities(),
		rng: new Rng(1),
		debug: new Debug(),
		settings: { get: () => ({ damageTaken: 1 }) },
	} as unknown as GameContext;
	const heir = createPlayerSystem();
	const combat = createCombatSystem();
	heir.init(ctx);
	combat.init(ctx);
	bus.emit('run:started', { runId: 'r1' } as never);
	const blocked: GameEvents['gift:blocked'][] = [];
	bus.on('gift:blocked', (e) => blocked.push(e));
	const frame = (seconds: number) => {
		for (let t = 0; t < seconds; t += DT) heir.frame!(1, DT);
	};
	const over = () => scene.getObjectByName('heir-over') as Mesh;
	return {
		ctx, time, blocked, frame,
		/** A blow from the east, travelling west. */
		blow(damage = 1) {
			bus.emit('enemy:attack', { id: 'e1', origin: { x: 0.5, y: 0.6, z: 0 }, direction: { x: -1, y: 0, z: 0 }, radius: 0.9, damage, knockback: 9 });
			time.inHitStop = true;
			frame(DT);
		},
		settle() {
			time.inHitStop = false;
			frame(1);
			combat.update!(HURT_IFRAMES + 0.01);
		},
		clip: () => (ctx.debug.snapshot().heirVisual as { clip: string }).clip,
		flash: () => (over().material as MeshStandardMaterial).emissive.r,
		shield: () => scene.getObjectByName('shield-over') !== undefined,
	};
}

it('shows a turned blow as a block and a landed one as a hurt', async () => {
	const s = await setup(2);
	s.blow();
	expect([s.clip(), s.flash()]).toEqual(['guard', 0]);
	// The way the heir is pushed: away from the blow.
	expect(s.blocked[0]!.direction!.x).toBeLessThan(0);
	s.settle();
	// Too small for the shield, so it hurts though there is one.
	s.blow(0.25);
	expect(s.clip()).toBe('hurt');
	expect(s.flash()).toBeGreaterThan(0);
	expect(s.blocked).toHaveLength(1);
});

it('holds the shield up through the pause of the blow that splits it, then lets it go', async () => {
	const s = await setup(1);
	s.blow();
	expect([s.clip(), s.flash(), s.shield()]).toEqual(['guard', 0, true]);
	s.time.inHitStop = false;
	s.frame(DT);
	expect(s.shield()).toBe(false);
	s.settle();
	s.blow();
	expect(s.clip()).toBe('hurt');
	expect(s.flash()).toBeGreaterThan(0);
});
