import type { EventBus } from './bus';
import type { GameEvents } from './events';
import { DEFAULT_BINDINGS, type Bindings } from './input/bindings';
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
	/** Gamepad rumble on or off. */
	rumble: boolean;
	/** Master volume, 0-1. */
	volume: number;
	bindings: Bindings;
}

export const DEFAULT_SETTINGS: Settings = {
	gameSpeed: 1,
	damageTaken: 1,
	textScale: 1,
	colourSafe: false,
	screenShake: 1,
	rumble: true,
	volume: 0.8,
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
		const defaults = structuredClone(DEFAULT_SETTINGS);
		try {
			const raw = this.storage.getItem(KEY);
			if (!raw) return defaults;
			const saved = JSON.parse(raw) as Partial<Settings>;
			return {
				...defaults,
				...saved,
				bindings: {
					keyboard: { ...defaults.bindings.keyboard, ...saved.bindings?.keyboard },
					gamepad: { ...defaults.bindings.gamepad, ...saved.bindings?.gamepad },
				},
			};
		} catch {
			return defaults;
		}
	}
}
