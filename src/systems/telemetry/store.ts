import { STORAGE_PREFIX, type KeyValueStorage } from '@core/storage';
import { TELEMETRY_VERSION, type SessionRecord } from './schema';

export const TELEMETRY_KEY = `${STORAGE_PREFIX}telemetry`;
export const MAX_SESSIONS = 30;
/** Stay well under the ~5 MB localStorage quota shared with the save. */
export const MAX_BYTES = 1_500_000;

interface Stored {
	version: typeof TELEMETRY_VERSION;
	sessions: SessionRecord[];
}

/** Past sessions in this browser, oldest first. Unreadable or old-version data is dropped. */
export function loadSessions(storage: KeyValueStorage): SessionRecord[] {
	try {
		const raw = storage.getItem(TELEMETRY_KEY);
		if (!raw) return [];
		const data = JSON.parse(raw) as Partial<Stored>;
		return data.version === TELEMETRY_VERSION && Array.isArray(data.sessions) ? data.sessions : [];
	} catch {
		return [];
	}
}

/** Write past sessions plus the live one, dropping the oldest to fit the limits. Returns what was kept. */
export function saveSessions(storage: KeyValueStorage, past: SessionRecord[], live: SessionRecord): SessionRecord[] {
	let sessions = [...past.filter((s) => s.sessionId !== live.sessionId), live].slice(-MAX_SESSIONS);
	let json = JSON.stringify({ version: TELEMETRY_VERSION, sessions } satisfies Stored);
	while (json.length > MAX_BYTES && sessions.length > 1) {
		sessions = sessions.slice(1);
		json = JSON.stringify({ version: TELEMETRY_VERSION, sessions } satisfies Stored);
	}
	try {
		storage.setItem(TELEMETRY_KEY, json);
	} catch {
		// Quota or private mode: keep recording in memory; export still works.
	}
	return sessions;
}

export function clearSessions(storage: KeyValueStorage): void {
	storage.removeItem(TELEMETRY_KEY);
}
