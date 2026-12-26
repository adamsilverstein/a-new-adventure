import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './bus';
import { DEFAULT_SETTINGS, SettingsStore } from './settings';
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

	it('keeps the pointer choice across sessions, on by default, and ignores a bad value (#571)', () => {
		const storage = new MemoryStorage();
		expect(new SettingsStore(storage, new EventBus()).get().pointer).toBe(true);
		new SettingsStore(storage, new EventBus()).set({ pointer: false });
		expect(new SettingsStore(storage, new EventBus()).get().pointer).toBe(false);
		storage.setItem('ana:settings', JSON.stringify({ pointer: 'no' }));
		expect(new SettingsStore(storage, new EventBus()).get().pointer).toBe(true);
	});

	it('keeps the minimap choice across sessions, off by default, and ignores a bad value (#193)', () => {
		const storage = new MemoryStorage();
		expect(new SettingsStore(storage, new EventBus()).get().minimap).toBe(false);
		new SettingsStore(storage, new EventBus()).set({ minimap: true });
		expect(new SettingsStore(storage, new EventBus()).get().minimap).toBe(true);
		storage.setItem('ana:settings', JSON.stringify({ minimap: 'yes' }));
		expect(new SettingsStore(storage, new EventBus()).get().minimap).toBe(false);
	});

	it('merges saved bindings over defaults', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:settings', JSON.stringify({ bindings: { keyboard: { dash: ['KeyL'] } } }));
		const s = new SettingsStore(storage, new EventBus()).get();
		expect(s.bindings.keyboard.dash).toEqual(['KeyL']);
		expect(s.bindings.keyboard.attack.length).toBeGreaterThan(0);
	});

	it('repairs a garbage save instead of breaking the loop or input', () => {
		const storage = new MemoryStorage();
		storage.setItem(
			'ana:settings',
			JSON.stringify({ gameSpeed: '1', damageTaken: null, textScale: 99, volume: -1, rumble: 'yes', bindings: { keyboard: { dash: 'Space', attack: [1] }, gamepad: { dash: ['A'] } } }),
		);
		const s = new SettingsStore(storage, new EventBus()).get();
		expect(s).toMatchObject({ gameSpeed: 1, damageTaken: 1, textScale: 2, volume: 0, rumble: true });
		expect(s.bindings.keyboard.dash).toEqual(DEFAULT_SETTINGS.bindings.keyboard.dash);
		expect(s.bindings.keyboard.attack).toEqual(DEFAULT_SETTINGS.bindings.keyboard.attack);
		expect(s.bindings.gamepad.dash).toEqual(DEFAULT_SETTINGS.bindings.gamepad.dash);
	});

	it('defaults and clamps the bus volumes, so an M1 settings save gains them', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:settings', JSON.stringify({ volume: 0.5, sfxVolume: 3 }));
		const s = new SettingsStore(storage, new EventBus()).get();
		expect(s).toMatchObject({ volume: 0.5, musicVolume: 0.7, sfxVolume: 1 });
		expect(s.bindings.keyboard.cast).toEqual(DEFAULT_SETTINGS.bindings.keyboard.cast);
	});

	it('moves pad Back off pause in an M1 save, so it only opens the map', () => {
		const storage = new MemoryStorage();
		storage.setItem('ana:settings', JSON.stringify({ bindings: { gamepad: { pause: [9, 8] } } }));
		const s = new SettingsStore(storage, new EventBus()).get();
		expect(s.bindings.gamepad.pause).toEqual([9]);
		expect(s.bindings.gamepad.map).toEqual([8]);
		storage.setItem('ana:settings', JSON.stringify({ bindings: { gamepad: { pause: [8] } } }));
		expect(new SettingsStore(storage, new EventBus()).get().bindings.gamepad.pause).toEqual([8]);
	});
});
