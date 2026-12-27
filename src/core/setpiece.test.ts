import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from './bus';
import type { GameContext } from './context';
import type { GameEvents } from './events';
import { createSetPieces } from './setpiece';

vi.mock('@art/look/index', () => ({ createSetPiecePainter: () => ({ card() {}, hearth() {}, scene() {}, dispose() {} }) }));

describe('the generation card', () => {
	let bus: EventBus<GameEvents>;
	let read: () => { mode: string | null };
	let pieces: ReturnType<typeof createSetPieces>;

	beforeEach(() => {
		vi.stubGlobal('document', { documentElement: { dataset: {} } });
		bus = new EventBus<GameEvents>();
		pieces = createSetPieces({ renderer: {}, bus, options: {}, debug: { expose: (_: string, fn: typeof read) => (read = fn) } } as unknown as GameContext);
	});
	afterEach(() => {
		pieces?.dispose();
		vi.unstubAllGlobals();
	});

	const card = (generation: number) => bus.emit('generation:started', { generation, heirName: 'Rowan', changedRooms: [] });
	const ended = () => bus.emit('run:ended', { runId: 'g1-r1', durationMs: 1, cause: 'died' });
	const started = (generation: number) => bus.emit('run:started', { runId: `g${generation}-r1`, generation, heirName: 'Rowan' });

	it('goes when the first heir\'s card is over: nothing is asked after it', () => {
		card(1);
		started(1);
		expect(read().mode).toBe('card');
		bus.emit('intro:finished', { generation: 1 });
		expect(read().mode).toBeNull();
	});

	it('keeps the new heir\'s portrait up under Continue, until it is pressed (#667)', () => {
		card(1);
		started(1);
		bus.emit('intro:finished', { generation: 1 });
		ended();
		card(2);
		bus.emit('intro:finished', { generation: 2 });
		expect(read().mode).toBe('card');
		bus.emit('run:continue', { generation: 2 });
		expect(read().mode).toBeNull();
		started(2);
		expect(read().mode).toBeNull();
	});

	it('goes with its card after a reload mid-handoff, where the run starts by itself', () => {
		ended();
		card(2);
		started(2);
		bus.emit('intro:finished', { generation: 2 });
		expect(read().mode).toBeNull();
	});
});
