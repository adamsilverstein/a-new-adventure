import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './bus';
import { SettingsStore } from './settings';
import { MemoryStorage } from './storage';

describe('SettingsStore', () => {
	it('persists patches and emits only changed keys', () => {
		const storage = new MemoryStorage();
		const bus = new EventBus();
		const spy = vi.fn();
		bus.on('settings:changed', spy);
		const store = new SettingsStore(storage, bus);
		store.set({ gameSpeed: 0.5, textScale: 1 });
		expect(spy).toHaveBeenCalledWith(expect.objectContaining({ changed: ['gameSpeed'] }));
		expect(new SettingsStore(storage, bus).get().gameSpeed).toBe(0.5);
	});

	it('merges saved bindings over defaults', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:settings', JSON.stringify({ bindings: { keyboard: { dash: ['KeyL'] } } }));
		const s = new SettingsStore(storage, new EventBus()).get();
		expect(s.bindings.keyboard.dash).toEqual(['KeyL']);
		expect(s.bindings.keyboard.attack.length).toBeGreaterThan(0);
	});
});
