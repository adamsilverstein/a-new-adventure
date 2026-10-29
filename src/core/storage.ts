/** Minimal Storage shape so stores can be tested with an in-memory map. */
export interface KeyValueStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export class MemoryStorage implements KeyValueStorage {
	private map = new Map<string, string>();
	getItem(key: string): string | null {
		return this.map.get(key) ?? null;
	}
	setItem(key: string, value: string): void {
		this.map.set(key, value);
	}
	removeItem(key: string): void {
		this.map.delete(key);
	}
}

/** localStorage when available and writable, otherwise memory (private mode, tests). */
export function browserStorage(): KeyValueStorage {
	try {
		const probe = '__ana_probe__';
		globalThis.localStorage.setItem(probe, '1');
		globalThis.localStorage.removeItem(probe);
		return globalThis.localStorage;
	} catch {
		return new MemoryStorage();
	}
}

export const STORAGE_PREFIX = 'ana:';
