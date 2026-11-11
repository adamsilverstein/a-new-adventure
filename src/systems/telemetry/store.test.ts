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

	it('keeps M1 (version 1) sessions, with the M2 fields filled in empty', () => {
		const storage = new MemoryStorage();
		const m1Run = { runId: 'r1', counts: { smashes: 2 }, rooms: [{ roomId: 'village' }], changedRoomsEntered: [] } as unknown as SessionRecord['runs'][number];
		storage.setItem(TELEMETRY_KEY, JSON.stringify({ version: 1, sessions: [session('m1', [m1Run])] }));
		const [loaded] = loadSessions(storage);
		expect(loaded?.sessionId).toBe('m1');
		expect(loaded?.runs[0]).toMatchObject({ counts: { smashes: 2, swarmHits: 0 }, magic: { casts: 0 }, story: { npcTalks: 0 }, guardian: { attempts: 0 }, tellsSeen: [] });
	});

	it('keeps M2 (version 2) sessions, with the M3a fields filled in empty', () => {
		const storage = new MemoryStorage();
		const m2Run = { runId: 'r1', counts: {}, rooms: [], changedRoomsEntered: [], story: { barks: {}, npcTalks: 3, storylets: 0 }, guardian: { attempts: 1, encounters: [], yielded: 0, outcomes: [], sealBroken: false } } as unknown as SessionRecord['runs'][number];
		storage.setItem(TELEMETRY_KEY, JSON.stringify({ version: 2, sessions: [session('m2', [m2Run])] }));
		const [loaded] = loadSessions(storage);
		expect(loaded?.runs[0]).toMatchObject({ story: { npcTalks: 3, npcReplies: 0 }, guardian: { attempts: 1, fights: [], results: {} }, river: { route: [], turn: null } });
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
