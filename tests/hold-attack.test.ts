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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayerSystem } from '../src/systems/player';
import { HOLD_EVERY } from '../src/systems/player/hold';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';

const DT = 1 / 60;
const HIT = { attackerId: 'rusher', amount: 1, direction: { x: 1, y: 0, z: 0 }, knockback: 0, position: { x: 0, y: 0, z: 0 } };

let pad: { connected: boolean; axes: number[]; buttons: { pressed: boolean }[] };
beforeEach(() => {
	pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
	vi.stubGlobal('navigator', { getGamepads: () => [pad] });
});
afterEach(() => vi.unstubAllGlobals());

/** The real heir on the real input, which hears real key, mouse, touch and gamepad presses. */
async function setup() {
	const bus = new EventBus<GameEvents>();
	const target = new EventTarget();
	const input = new Input(DEFAULT_BINDINGS, bus);
	input.attach(target as unknown as Window, Object.assign(target, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }) as unknown as HTMLElement);
	const entities = new Entities();
	const camera = new PerspectiveCamera();
	camera.position.set(0, 12, 8);
	camera.lookAt(0, 0, 0);
	const time = { inHitStop: false, elapsed: 0 };
	const ctx = {
		scene: new Scene(), bus, entities, input, camera, time, debug: new Debug(), run: newRunState(),
		kingdom: new KingdomStore(new MemoryStorage(), bus, 'hold-test', 1),
		options: { skipIntro: false },
		physics: await createPhysics(),
	} as unknown as GameContext;
	const player = createPlayerSystem();
	player.init(ctx);
	bus.emit('run:started', { runId: 'r1' } as never);
	const swings: { at: number; combo: number; gap: number | undefined; x: number; z: number }[] = [];
	bus.on('player:attack', (a) => swings.push({ at: time.elapsed, combo: a.dashStrike ? -1 : a.damage === DEFAULT_TUNING.attackDamage[2] ? 2 : 0, gap: a.pressGap, x: a.direction.x, z: a.direction.z }));
	const key = (code: string, down: boolean) => void target.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat: false }));
	const mouse = (button: number, down: boolean) => void target.dispatchEvent(Object.assign(new Event(down ? 'mousedown' : 'mouseup'), { button }));
	const point = (x: number, y: number) => void target.dispatchEvent(Object.assign(new Event('mousemove'), { clientX: x, clientY: y }));
	const steps = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds / DT); i++) {
			time.elapsed += DT;
			player.update!(DT);
			input.nextStep();
		}
	};
	/** The heir stands still for this long, a poll to a step. */
	const run = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds / DT); i++) {
			input.poll(DT);
			steps(DT);
		}
	};
	return { bus, entities, input, swings, key, mouse, point, run, steps, heir: entities.player! };
}
type Game = Awaited<ReturnType<typeof setup>>;

const DEVICES: [string, (g: Game, down: boolean) => void][] = [
	['a key', (g, down) => g.key('KeyJ', down)],
	['the mouse', (g, down) => g.mouse(0, down)],
	['a thumb', (g, down) => (down ? g.input.touch.press('attack', 7) : g.input.touch.release('attack', 7))],
	['a gamepad', (_, down) => (pad.buttons[DEFAULT_BINDINGS.gamepad.attack[0]!]!.pressed = down)],
];

describe('holding Attack', () => {
	it.each(DEVICES)('swings steadily, only ever the first of the combo: %s', async (_, hold) => {
		const g = await setup();
		hold(g, true);
		g.run(3.1);
		expect(g.swings).toHaveLength(6);
		g.swings.slice(1).forEach((s, i) => expect(s.at - g.swings[i]!.at).toBeCloseTo(HOLD_EVERY, 1));
		expect(g.swings.every((s) => s.combo === 0)).toBe(true);
		hold(g, false);
		g.run(2);
		expect(g.swings).toHaveLength(6);
	});

	it('leaves a tap, and the combo pressed in rhythm, as they were', async () => {
		const g = await setup();
		for (let i = 0; i < 3; i++) {
			g.key('KeyJ', true);
			g.run(0.12);
			g.key('KeyJ', false);
			g.run(0.18);
		}
		g.run(2);
		expect(g.swings.map((s) => s.combo)).toEqual([0, 0, 2]);
		expect(HOLD_EVERY).toBeGreaterThan(DEFAULT_TUNING.comboWindow);
	});

	it('takes a tap on a slow machine for a tap, with a quarter second of play to each frame', async () => {
		const g = await setup();
		const frame = () => {
			g.input.poll(0.25);
			g.steps(0.25);
		};
		g.key('KeyJ', true);
		frame();
		g.key('KeyJ', false);
		for (let i = 0; i < 6; i++) frame();
		expect(g.swings).toHaveLength(1);
	});

	it('is not mashing, even straight after two quick taps', async () => {
		const g = await setup();
		g.key('KeyJ', true);
		g.run(0.05);
		g.key('KeyJ', false);
		g.run(0.05);
		g.key('KeyJ', true);
		g.run(2);
		expect(g.swings[1]!.gap).toBeLessThan(0.2);
		expect(g.swings.length).toBeGreaterThan(3);
		for (const s of g.swings.slice(2)) expect(s.gap).toBeUndefined();
	});

	it('follows the pointer while a mouse button is held, long after it last moved', async () => {
		const g = await setup();
		g.point(90, 50);
		g.mouse(0, true);
		g.run(4);
		expect(g.swings.length).toBeGreaterThan(5);
		for (const s of g.swings) expect(s.x).toBeGreaterThan(0.8);
	});

	const STOPS: [string, (g: Game) => void][] = [
		['the heir is hit', (g) => void g.entities.damageables.get('player')!.onHit!(HIT)],
		['the heir dashes', (g) => {
			g.key('Space', true);
			g.run(0.05);
			g.key('Space', false);
		}],
		['a cinematic takes over', (g) => {
			g.bus.emit('cinematic:started', { id: 'x' } as never);
			g.run(0.5);
			g.bus.emit('cinematic:ended', { id: 'x' } as never);
		}],
		['the game was paused', (g) => {
			g.bus.emit('game:paused', {});
			g.bus.emit('game:resumed', {});
		}],
		['the heir changes room', (g) => g.bus.emit('room:entered', { roomId: 'market-street', stateId: 'base', fromRoomId: 'village', doorId: null, spawn: { x: 0, y: 0, z: 0 } })],
		['the heir falls in a gap', (g) => g.heir.teleport({ x: 1, y: 0, z: 0 })],
	];
	it.each(STOPS)('stops when %s, until a new press', async (_, stop) => {
		const g = await setup();
		g.key('KeyJ', true);
		g.run(1);
		expect(g.swings).toHaveLength(2);
		stop(g);
		g.run(2);
		expect(g.swings).toHaveLength(2);
		g.key('KeyJ', false);
		g.key('KeyJ', true);
		g.run(1);
		expect(g.swings).toHaveLength(4);
	});

	it('does not start from a press made on a card', async () => {
		const g = await setup();
		g.bus.emit('generation:started', {} as never);
		g.key('KeyJ', true);
		g.run(0.5);
		g.bus.emit('run:continue', {} as never);
		g.run(2);
		expect(g.swings).toEqual([]);
	});
});
