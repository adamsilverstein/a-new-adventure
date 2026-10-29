import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '@core/storage';
import type { SessionRecord } from './schema';
import { MAX_SESSIONS, TELEMETRY_KEY, clearSessions, loadSessions, saveSessions } from './store';

const session = (id: string, runs: SessionRecord['runs'] = []): SessionRecord => ({
	sessionId: id,
	startedAt: '2026-01-01T00:00:00.000Z',
	lastActiveAt: '2026-01-01T00:00:00.000Z',
	kingdomId: 'k',
	seed: 1,
	activeMs: 0,
	pausedMs: 0,
	runs,
});

describe('telemetry store', () => {
	it('round-trips sessions and replaces the live one in place', () => {
		const storage = new MemoryStorage();
		saveSessions(storage, [session('a')], session('b'));
		const live = { ...session('b'), activeMs: 99 };
		saveSessions(storage, loadSessions(storage), live);
		const loaded = loadSessions(storage);
		expect(loaded.map((s) => s.sessionId)).toEqual(['a', 'b']);
		expect(loaded[1]?.activeMs).toBe(99);
	});

	it('keeps at most MAX_SESSIONS, dropping the oldest', () => {
		const storage = new MemoryStorage();
		const past = Array.from({ length: MAX_SESSIONS + 5 }, (_, i) => session(`s${i}`));
		const kept = saveSessions(storage, past, session('live'));
		expect(kept).toHaveLength(MAX_SESSIONS);
		expect(kept.at(-1)?.sessionId).toBe('live');
		expect(kept[0]?.sessionId).toBe('s6');
	});

	it('ignores corrupt or old-version data', () => {
		const storage = new MemoryStorage();
		storage.setItem(TELEMETRY_KEY, '{not json');
		expect(loadSessions(storage)).toEqual([]);
		storage.setItem(TELEMETRY_KEY, JSON.stringify({ version: 0, sessions: [session('a')] }));
		expect(loadSessions(storage)).toEqual([]);
	});

	it('survives a storage that throws on write', () => {
		const storage = new MemoryStorage();
		storage.setItem = () => {
			throw new Error('quota');
		};
		expect(saveSessions(storage, [], session('a'))).toHaveLength(1);
		clearSessions(storage);
	});
});
