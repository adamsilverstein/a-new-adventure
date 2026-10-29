import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './bus';

describe('EventBus', () => {
	it('delivers typed payloads in subscription order', () => {
		const bus = new EventBus();
		const calls: string[] = [];
		bus.on('loot:banked', (p) => calls.push(`a${p.amount}`));
		bus.on('loot:banked', (p) => calls.push(`b${p.bankTotal}`));
		bus.emit('loot:banked', { amount: 5, bankTotal: 12 });
		expect(calls).toEqual(['a5', 'b12']);
	});

	it('unsubscribes, supports once and onAny, and keeps a bounded log', () => {
		const bus = new EventBus();
		const handler = vi.fn();
		const off = bus.on('game:paused', handler);
		const onceHandler = vi.fn();
		bus.once('game:paused', onceHandler);
		const any = vi.fn();
		bus.onAny(any);
		bus.logLimit = 2;
		bus.emit('game:paused', {});
		off();
		bus.emit('game:paused', {});
		bus.emit('game:resumed', {});
		expect(handler).toHaveBeenCalledTimes(1);
		expect(onceHandler).toHaveBeenCalledTimes(1);
		expect(any).toHaveBeenCalledTimes(3);
		expect(bus.log.map((e) => e.type)).toEqual(['game:paused', 'game:resumed']);
	});
});
