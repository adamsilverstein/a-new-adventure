import type { EventBus } from './bus';
import type { GameEvents } from './events';
import { ACTIONS, DEFAULT_BINDINGS, type Bindings } from './input/bindings';
import { STORAGE_PREFIX, type KeyValueStorage } from './storage';

/** Player-facing settings, persisted across sessions. The settings/ system owns the UI. */
export interface Settings {
	/** Game-speed assist, multiplies simulation time. 0.25-1.5. */
	gameSpeed: number;
	/** Damage-taken assist, multiplies damage to the heir. 0-2. */
	damageTaken: number;
	/** UI text scale. 0.75-2. Applied as the --text-scale CSS variable on #overlay. */
	textScale: number;
	/** Swap tells and HUD to the colour-blind-safe palette (shape + value, never hue alone). */
	colourSafe: boolean;
	/** Screen shake multiplier. 0 disables. */
	screenShake: number;
	/** Keep the minimap up all the time, instead of a moment on entering each room (#193). */
	minimap: boolean;
	/** Point to the next goal when the player seems lost (#571). */
	pointer: boolean;
	/** Gamepad rumble on or off. */
	rumble: boolean;
	/** Master volume, 0-1. */
	volume: number;
	/** Music bus volume under the master, 0-1. */
	musicVolume: number;
	/** Effects bus volume under the master, 0-1. */
	sfxVolume: number;
	bindings: Bindings;
}

export const DEFAULT_SETTINGS: Settings = {
	gameSpeed: 1,
	damageTaken: 1,
	textScale: 1,
	colourSafe: false,
	screenShake: 1,
	rumble: true,
	minimap: false,
	pointer: true,
	volume: 0.8,
	musicVolume: 0.7,
	sfxVolume: 0.9,
	bindings: DEFAULT_BINDINGS,
};

const KEY = `${STORAGE_PREFIX}settings`;

export class SettingsStore {
	private current: Settings;

	constructor(
		private readonly storage: KeyValueStorage,
		private readonly bus: EventBus<GameEvents>,
	) {
		this.current = this.load();
	}

	get(): Readonly<Settings> {
		return this.current;
	}

	/** Merge a patch, persist, and emit settings:changed with the keys that changed. */
	set(patch: Partial<Settings>): void {
		const changed = (Object.keys(patch) as (keyof Settings)[]).filter(
			(k) => JSON.stringify(patch[k]) !== JSON.stringify(this.current[k]),
		);
		if (changed.length === 0) return;
		this.current = { ...this.current, ...patch };
		this.storage.setItem(KEY, JSON.stringify(this.current));
		this.bus.emit('settings:changed', { settings: this.current, changed });
	}

	reset(): void {
		this.set(structuredClone(DEFAULT_SETTINGS));
	}

	private load(): Settings {
		try {
			const raw = this.storage.getItem(KEY);
			return raw ? sanitizeSettings(JSON.parse(raw)) : structuredClone(DEFAULT_SETTINGS);
		} catch {
			return structuredClone(DEFAULT_SETTINGS);
		}
	}
}

const RANGES: Record<'gameSpeed' | 'damageTaken' | 'textScale' | 'screenShake' | 'volume' | 'musicVolume' | 'sfxVolume', [number, number]> = {
	gameSpeed: [0.25, 1.5],
	damageTaken: [0, 2],
	textScale: [0.75, 2],
	screenShake: [0, 2],
	volume: [0, 1],
	musicVolume: [0, 1],
	sfxVolume: [0, 1],
};

/**
 * Rebuild settings from untrusted saved JSON: clamp numbers, keep only real
 * booleans and well-formed bindings, default everything else. A bad save
 * must never stall the loop or break input.
 */
export function sanitizeSettings(saved: unknown): Settings {
	const out = structuredClone(DEFAULT_SETTINGS);
	if (!saved || typeof saved !== 'object') return out;
	const s = saved as Record<string, unknown>;
	for (const [key, [min, max]] of Object.entries(RANGES) as [keyof typeof RANGES, [number, number]][]) {
		const v = s[key];
		if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
	}
	if (typeof s.colourSafe === 'boolean') out.colourSafe = s.colourSafe;
	if (typeof s.rumble === 'boolean') out.rumble = s.rumble;
	if (typeof s.minimap === 'boolean') out.minimap = s.minimap;
	if (typeof s.pointer === 'boolean') out.pointer = s.pointer;
	const bindings = (s.bindings ?? {}) as Record<string, unknown>;
	// M1 paused on pad Back (8) too; M2 moved Back to map. Drop it from an untouched M1 pause binding.
	const pad = bindings.gamepad as Record<string, unknown> | undefined;
	if (pad && JSON.stringify(pad.pause) === '[9,8]') pad.pause = [9];
	for (const device of ['keyboard', 'gamepad'] as const) {
		const saved = (bindings[device] ?? {}) as Record<string, unknown>;
		const type = device === 'keyboard' ? 'string' : 'number';
		for (const action of ACTIONS) {
			const list = saved[action];
			if (Array.isArray(list) && list.every((x) => typeof x === type)) {
				(out.bindings[device] as Record<string, unknown[]>)[action] = [...list];
			}
		}
	}
	return out;
}
