import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState } from '@core/entities';
import type { GameEvents } from '@core/events';
import { DEFAULT_BINDINGS } from '@core/input/bindings';
import { Input } from '@core/input/input';
import { KingdomStore } from '@core/kingdom';
import { createPhysics } from '@core/physics';
import { MemoryStorage } from '@core/storage';
import { PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { createPlayerSystem } from '../src/systems/player';

const DT = 1 / 60;

/** The real heir on the real input, told of a new generation the way hud/ and generation/ do. */
async function setup() {
	const bus = new EventBus<GameEvents>();
	const target = new EventTarget();
	const input = new Input(DEFAULT_BINDINGS, bus);
	input.attach(target as unknown as Window, target as unknown as HTMLElement);
	const entities = new Entities();
	const ctx = {
		scene: new Scene(), bus, entities, input, camera: new PerspectiveCamera(), time: { inHitStop: false, elapsed: 0 }, debug: new Debug(), run: newRunState(),
		kingdom: new KingdomStore(new MemoryStorage(), bus, 'card-dash', 1),
		options: { skipIntro: false },
		physics: await createPhysics(),
	} as unknown as GameContext;
	const player = createPlayerSystem();
	player.init(ctx);
	bus.emit('run:started', { runId: 'r1' } as never);
	const dashes: string[] = [];
	bus.on('player:dash', () => dashes.push('dash'));
	bus.on('player:dash-ended', () => dashes.push('ended'));
	const tap = (code: string) => {
		for (const type of ['keydown', 'keyup']) target.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
	};
	const steps = (n: number) => {
		for (let i = 0; i < n; i++) {
			input.poll(DT);
			player.update!(DT);
			input.nextStep();
		}
	};
	return { bus, tap, steps, dashes, heir: entities.player! };
}

it('leaves a dash, and one pressed during it, behind when the title card comes up (#775)', async () => {
	const { bus, tap, steps, dashes, heir } = await setup();
	tap('Space');
	steps(2);
	tap('Space');
	steps(1);
	expect(dashes).toEqual(['dash']);
	bus.emit('generation:started', { generation: 2, heirName: 'Wren', changedRooms: [] });
	expect(heir.dashing).toBe(false);
	steps(120);
	bus.emit('intro:finished', { generation: 2 });
	bus.emit('run:continue', { generation: 2 });
	const at = heir.position.x + heir.position.z;
	steps(60);
	expect(dashes).toEqual(['dash']);
	expect(heir.position.x + heir.position.z).toBeCloseTo(at, 5);
});
