import { describe, expect, it } from 'vitest';
import { EventBus } from './bus';
import { KingdomStore } from './kingdom';
import { forgetLife, lifeOf, mendLife, newLife } from './life';
import { MemoryStorage } from './storage';

const store = (storage = new MemoryStorage()) => new KingdomStore(storage, new EventBus(), 'k', 1);

describe('the record of a life (#830)', () => {
	it('lasts as long as the heir, through a reload', () => {
		const storage = new MemoryStorage();
		const first = store(storage);
		lifeOf(first).beaten.push('weir:a');
		first.save();
		const again = store(storage);
		expect(lifeOf(again).beaten).toEqual(['weir:a']);
		again.update((k) => void k.generation++);
		expect(lifeOf(again)).toEqual(newLife(2));
	});

	it('begins again when the heir sets out from the village', () => {
		const k = store();
		lifeOf(k).smashed.push('weir:pot');
		forgetLife(k);
		expect(lifeOf(k)).toEqual(newLife(1));
	});

	it('reads what a hand-edited save can hold', () => {
		const k = store();
		Object.assign(lifeOf(k), { hearts: 'two', at: { roomId: 'weir', x: null, z: 1 }, visited: 'weir', beaten: [1, 'a'], smashed: null, begun: 1, out: 'yes' });
		mendLife(k);
		expect(lifeOf(k)).toEqual({ ...newLife(1), beaten: ['a'] });
		lifeOf(k).hearts = -1;
		mendLife(k);
		expect(lifeOf(k).hearts).toBeNull();
	});
});
