import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities } from '@core/entities';
import type { GameEvents } from '@core/events';
import { GameTime } from '@core/loop';
import { Rng } from '@core/rng';
import { SettingsStore } from '@core/settings';
import { MemoryStorage } from '@core/storage';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from './fake-context';
import { MUSIC_LOAD_TRIES } from './music-loader';

/**
 * The music's code failing to load (#485), with `./music` mocked. Each test loads audio/ afresh, so the mock
 * reaches its `import('./music')`.
 */
let loads = 0;
/** Loads that fail before one succeeds. */
let failFirst = Infinity;

/** The real Music would build a whole score on the fake context; a stand-in says it was made. */
class StubMusic {
	static made = 0;
	/** Make the constructor throw, as a player that can't build on this context would. */
	static breaks = false;
	/** Make `setState` throw, after the constructor has built the player. */
	static stateBreaks = false;
	static updates = 0;
	static disposed = 0;
	constructor() {
		if (StubMusic.breaks) throw new Error('cannot build');
		StubMusic.made++;
	}
	setState(): void {
		if (StubMusic.stateBreaks) throw new Error('cannot start');
	}
	setPaused(): void {}
	rekey(): void {}
	update(): void {
		StubMusic.updates++;
	}
	dispose(): void {
		StubMusic.disposed++;
	}
	snapshot(): object {
		return {};
	}
	river = { update(): void {} };
}

beforeEach(() => {
	loads = 0;
	failFirst = Infinity;
	StubMusic.made = 0;
	StubMusic.breaks = false;
	StubMusic.stateBreaks = false;
	StubMusic.updates = 0;
	StubMusic.disposed = 0;
	vi.resetModules();
	vi.doMock('./music', () => {
		loads++;
		if (loads <= failFirst) throw new Error(`chunk gone (${loads})`);
		return { Music: StubMusic };
	});
});

afterEach(() => {
	vi.doUnmock('./music');
	vi.restoreAllMocks();
});

/** Let the import settle: it goes through a few promise turns and the module loader. */
const settle = () => new Promise((done) => setTimeout(done, 0));

async function boot() {
	const { createAudioSystem } = await import('.');
	const { PadPresses } = await import('./pad');
	const bus = new EventBus<GameEvents>();
	const ctx = {
		bus,
		settings: new SettingsStore(new MemoryStorage(), bus),
		time: new GameTime(60),
		entities: new Entities(),
		rng: new Rng(1),
		debug: new Debug(),
		kingdom: { get: () => ({ generation: 1 }) },
	} as unknown as GameContext;
	const target = new EventTarget();
	const fake = new FakeAudioContext();
	fake.state = 'suspended';
	const audio = createAudioSystem({ target, create: () => fake.asContext(), hidden: () => false }, new PadPresses(() => null));
	audio.init(ctx);
	const failed: GameEvents['audio:music-failed'][] = [];
	bus.on('audio:music-failed', (e) => failed.push(e));
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	const room = () => bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
	// The first gesture makes the context, and the music's code starts loading.
	const gesture = () => target.dispatchEvent(new Event('keydown'));
	const music = () => ctx.debug.snapshot().music as { started?: boolean };
	return { audio, failed, warn, room, gesture, music };
}

describe('the music failing to load (#485)', () => {
	it('drops a failure that lands after dispose: no warning, no event', async () => {
		const t = await boot();
		t.gesture();
		t.audio.dispose!();
		await settle();
		expect(loads).toBe(1);
		expect(t.warn).not.toHaveBeenCalled();
		expect(t.failed).toEqual([]);
	});

	it('warns and tries again on the next room change while the game runs, up to the cap', async () => {
		const t = await boot();
		t.gesture();
		await settle();
		// Vitest wraps a throwing mock factory's error in its own message; any message will do.
		expect(t.failed).toEqual([{ attempt: 1, final: false, message: expect.any(String) }]);
		expect(t.warn).toHaveBeenCalledTimes(1);
		for (let i = 0; i < 5; i++) {
			t.room();
			await settle();
		}
		expect(loads).toBe(MUSIC_LOAD_TRIES);
		expect(t.failed.map((f) => [f.attempt, f.final])).toEqual([
			[1, false],
			[2, false],
			[3, true],
		]);
		expect(t.warn).toHaveBeenCalledTimes(3);
		expect(StubMusic.made).toBe(0);
		t.audio.dispose!();
	});

	it('plays once a retry loads, and tries nothing more', async () => {
		failFirst = 1;
		const t = await boot();
		t.gesture();
		await settle();
		expect(t.failed).toHaveLength(1);
		t.room();
		await settle();
		expect(StubMusic.made).toBe(1);
		t.room();
		await settle();
		expect(loads).toBe(2);
		expect(t.failed).toHaveLength(1);
		t.audio.dispose!();
	});

	it('does not load before the first gesture, whatever rooms come', async () => {
		const t = await boot();
		t.room();
		await settle();
		expect(loads).toBe(0);
		t.audio.dispose!();
	});

	it('says it has given up, and tries no more, when the code loads but the player fails to build', async () => {
		failFirst = 0;
		StubMusic.breaks = true;
		const t = await boot();
		t.gesture();
		await settle();
		expect(t.failed).toEqual([{ attempt: 1, final: true, message: 'cannot build' }]);
		expect(String(t.warn.mock.calls[0]![0])).toContain('giving up');
		t.room();
		await settle();
		expect(loads).toBe(1);
		t.audio.dispose!();
	});

	it('keeps no half-started player when starting it throws: nothing is updated each frame', async () => {
		failFirst = 0;
		StubMusic.stateBreaks = true;
		const t = await boot();
		t.gesture();
		await settle();
		// Built, then setState threw: reported as final, and the half-built player was let go.
		expect(StubMusic.made).toBe(1);
		expect(StubMusic.disposed).toBe(1);
		expect(t.failed).toEqual([{ attempt: 1, final: true, message: 'cannot start' }]);
		for (let i = 0; i < 5; i++) t.audio.frame!(0, 1 / 60);
		expect(StubMusic.updates).toBe(0);
		expect(t.music().started).toBe(false);
		t.audio.dispose!();
		// Disposing the system has no player of its own to dispose again.
		expect(StubMusic.disposed).toBe(1);
	});

	it('updates a player that started, so the frame check above can fail', async () => {
		failFirst = 0;
		const t = await boot();
		t.gesture();
		await settle();
		for (let i = 0; i < 5; i++) t.audio.frame!(0, 1 / 60);
		expect(StubMusic.updates).toBe(5);
		t.audio.dispose!();
	});
});
