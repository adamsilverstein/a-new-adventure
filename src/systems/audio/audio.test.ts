import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities } from '@core/entities';
import type { GameEvents } from '@core/events';
import { GameTime } from '@core/loop';
import { Rng } from '@core/rng';
import { DEFAULT_SETTINGS, SettingsStore } from '@core/settings';
import { MemoryStorage } from '@core/storage';
import { describe, expect, it, vi } from 'vitest';
import { createAudioSystem } from '.';
import { CUES, Ladder } from './cues';
import { CHIME_CYCLE, chimeKey } from './cues/chime';
import { AudioEngine, HIDE_FADE, MAX_VOICES } from './engine';
import { FakeAudioContext } from './fake-context';
import { busLevels, DUCK_LEVEL, Mixer } from './mixer';
import { MAX_PAN, panFor, PAN_RANGE } from './spatial';
import { GLINT_EVERY, GLINT_RANGE } from './triggers';
import { VoicePool } from './voices';

const defaults = { volume: DEFAULT_SETTINGS.volume, musicVolume: DEFAULT_SETTINGS.musicVolume, sfxVolume: DEFAULT_SETTINGS.sfxVolume };

function engine(fake = new FakeAudioContext(), warn = vi.fn()) {
	const e = new AudioEngine(defaults, { target: null, create: () => fake.asContext(), random: () => 0.5, warn });
	return { e, fake, warn };
}

/** An engine on a context still waiting for its gesture, with a page that can hide and show. */
function locked() {
	const target = new EventTarget();
	const fake = new FakeAudioContext();
	fake.state = 'suspended';
	let hidden = false;
	const e = new AudioEngine(defaults, { target, create: () => fake.asContext(), random: () => 0.5, hidden: () => hidden });
	const page = {
		hide() {
			hidden = true;
			target.dispatchEvent(new Event('visibilitychange'));
		},
		show() {
			hidden = false;
			target.dispatchEvent(new Event('visibilitychange'));
		},
	};
	return { e, fake, target, page };
}

/** Let a resolved `resume()` or `suspend()` run its follow-up. */
const settle = async () => {
	await Promise.resolve();
	await Promise.resolve();
};

describe('mixer', () => {
	it('keeps M1 effects loudness at the default settings', () => {
		const l = busLevels(DEFAULT_SETTINGS);
		expect(l.master).toBe(0.8);
		expect(l.sfx).toBeCloseTo(1);
		expect(l.music).toBeCloseTo(0.7);
	});

	it('bus gains follow the settings', () => {
		const fake = new FakeAudioContext();
		const mix = new Mixer(fake.asContext(), defaults);
		const gain = (id: 'music' | 'sfx' | 'ui') => (mix.bus(id) as unknown as { gain: { target: number } }).gain.target;
		mix.apply({ volume: 0.5, musicVolume: 0.2, sfxVolume: 0.45 });
		expect((mix.master as unknown as { gain: { target: number } }).gain.target).toBe(0.5);
		expect(gain('music')).toBeCloseTo(0.2);
		expect(gain('sfx')).toBeCloseTo(0.5);
		expect(gain('ui')).toBeCloseTo(0.5);
		expect(mix.level('sfx')).toBeCloseTo(0.25);
		mix.apply({ volume: 0, musicVolume: 1, sfxVolume: 1 });
		expect(mix.level('music')).toBe(0);
	});

	it('ducks only the music bus', () => {
		const mix = new Mixer(new FakeAudioContext().asContext(), { volume: 1, musicVolume: 1, sfxVolume: 0.9 });
		mix.duck(true);
		expect(mix.level('music')).toBeCloseTo(DUCK_LEVEL);
		expect(mix.level('sfx')).toBeCloseTo(1);
		mix.duck(false);
		expect(mix.level('music')).toBe(1);
	});

	it('routes music through the duck, effects straight to master, master to the destination', () => {
		const fake = new FakeAudioContext();
		const mix = new Mixer(fake.asContext(), defaults);
		const outs = (n: AudioNode) => (n as unknown as { outputs: { kind: string; outputs: unknown[] }[] }).outputs;
		expect(outs(mix.bus('sfx'))[0]).toBe(mix.master);
		expect(outs(mix.bus('music'))[0]).not.toBe(mix.master);
		expect(outs(outs(mix.bus('music'))[0] as unknown as AudioNode)[0]).toBe(mix.master);
		expect(outs(outs(mix.master)[0] as unknown as AudioNode)[0]).toBe(fake.destination);
	});
});

describe('voice pool', () => {
	it('drops the oldest voice when full', () => {
		const pool = new VoicePool(3);
		const stopped: string[] = [];
		const voice = (cue: string) => ({ cue, end: 10, stop: () => stopped.push(cue) });
		for (const cue of ['a', 'b', 'c', 'd']) pool.add(voice(cue), 0);
		expect(stopped).toEqual(['a']);
		expect(pool.cues()).toEqual(['b', 'c', 'd']);
		expect(pool.stolen).toBe(1);
	});

	it('frees finished voices before cutting live ones', () => {
		const pool = new VoicePool(2);
		const stop = vi.fn();
		pool.add({ cue: 'short', end: 0.1, stop }, 0);
		pool.add({ cue: 'long', end: 5, stop }, 0);
		pool.add({ cue: 'new', end: 5, stop }, 0.2);
		expect(stop).not.toHaveBeenCalled();
		expect(pool.cues()).toEqual(['long', 'new']);
	});
});

describe('audio engine', () => {
	it('unknown cues warn once and do nothing', () => {
		const { e, fake, warn } = engine();
		e.play('kazoo');
		e.play('kazoo');
		expect(warn).toHaveBeenCalledOnce();
		expect(fake.sources).toHaveLength(0);
		expect(e.snapshot()).toMatchObject({ counts: {}, sounded: 0, unknown: ['kazoo'] });
	});

	it('plays every catalogue cue onto its bus', () => {
		const { e, fake } = engine();
		for (const id of Object.keys(CUES)) e.play(id);
		expect(e.sounded).toBe(Object.keys(CUES).length);
		expect(fake.sources.length).toBeGreaterThan(Object.keys(CUES).length);
		expect(fake.sources.every((s) => s.started !== null && s.stopped !== null)).toBe(true);
	});

	it('caps voices at MAX_VOICES, cutting the oldest', () => {
		const { e, fake } = engine();
		for (let i = 0; i < MAX_VOICES + 4; i++) e.play('boom');
		const s = e.snapshot();
		expect(s.voices).toBe(MAX_VOICES);
		expect(s.stolen).toBe(4);
		// The first boom's sources were told to stop early.
		expect(fake.sources[0]!.stopped).toBeLessThan(0.4);
	});

	it('counts but stays silent without WebAudio, or before the unlock', () => {
		const none = new AudioEngine(defaults, { target: null });
		expect(none.state).toBe('unavailable');
		none.play('crunch');
		expect(none.snapshot()).toMatchObject({ counts: { crunch: 1 }, sounded: 0 });

		const fake = new FakeAudioContext();
		fake.state = 'suspended';
		const { e } = engine(fake);
		e.play('crunch');
		expect(e.snapshot()).toMatchObject({ counts: { crunch: 1 }, sounded: 0 });
	});

	it.each(['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])('unlocks on %s', async (type) => {
		const { e, fake, target } = locked();
		target.dispatchEvent(new Event(type));
		expect(fake.state).toBe('running');
		await settle();
		e.play('crunch');
		expect(e.sounded).toBe(1);
		e.dispose();
		expect(fake.state).toBe('closed');
	});

	it('keeps trying on each gesture until the context runs, then stops listening', async () => {
		const { fake, target } = locked();
		// A finger going down: the browser does not count it, so the resume stays pending.
		fake.allowResume = false;
		target.dispatchEvent(new Event('pointerdown'));
		await settle();
		expect(fake.state).toBe('suspended');
		expect(fake.resumes).toBe(1);
		// Lifting it does count.
		fake.allowResume = true;
		target.dispatchEvent(new Event('pointerup'));
		await settle();
		expect(fake.state).toBe('running');
		expect(fake.resumes).toBe(2);
		for (const type of ['touchend', 'click', 'keydown', 'pointerdown']) target.dispatchEvent(new Event(type));
		await settle();
		expect(fake.resumes).toBe(2);
	});

	it('listens again if the browser stops the context while the page is showing', async () => {
		const { fake, target } = locked();
		target.dispatchEvent(new Event('keydown'));
		await settle();
		// iOS does this for a phone call ("interrupted").
		fake.setState('suspended');
		target.dispatchEvent(new Event('click'));
		await settle();
		expect(fake.state).toBe('running');
		expect(fake.resumes).toBe(2);
	});

	describe('when the page hides', () => {
		const master = (e: AudioEngine) => (e.mixer!.master as unknown as { gain: { target: number } }).gain.target;

		it('fades out, suspends the context, and brings both back when the page shows', async () => {
			vi.useFakeTimers();
			try {
				const { e, fake, target, page } = locked();
				target.dispatchEvent(new Event('keydown'));
				await settle();
				expect(master(e)).toBe(defaults.volume);

				page.hide();
				// The fade comes first, so the suspend cuts silence, not a waveform.
				expect(master(e)).toBe(0);
				expect(fake.state).toBe('running');
				vi.advanceTimersByTime(HIDE_FADE * 1000);
				expect(fake.state).toBe('suspended');
				expect(fake.suspends).toBe(1);
				// A slider moved while hidden must not open the fade early.
				e.setVolumes({ ...defaults, volume: 0.5 });
				expect(master(e)).toBe(0);

				page.show();
				expect(fake.state).toBe('running');
				await settle();
				expect(master(e)).toBe(0.5);
				e.play('crunch');
				expect(e.sounded).toBe(1);
			} finally {
				vi.useRealTimers();
			}
		});

		it('showing again before the fade ends never suspends', async () => {
			vi.useFakeTimers();
			try {
				const { e, fake, target, page } = locked();
				target.dispatchEvent(new Event('keydown'));
				await settle();
				page.hide();
				page.show();
				vi.advanceTimersByTime(1000);
				await settle();
				expect(fake.suspends).toBe(0);
				expect(fake.state).toBe('running');
				expect(master(e)).toBe(defaults.volume);
			} finally {
				vi.useRealTimers();
			}
		});

		it('does not resume a context that was never unlocked', async () => {
			vi.useFakeTimers();
			try {
				const { e, fake, page } = locked();
				// A cue before any gesture makes the context, still suspended.
				e.play('crunch');
				page.hide();
				vi.advanceTimersByTime(1000);
				page.show();
				await settle();
				expect(fake.suspends).toBe(0);
				expect(fake.resumes).toBe(0);
				expect(fake.state).toBe('suspended');
			} finally {
				vi.useRealTimers();
			}
		});

		it('a gesture is asked for again if the browser will not resume by itself', async () => {
			vi.useFakeTimers();
			try {
				const { fake, target, page } = locked();
				target.dispatchEvent(new Event('keydown'));
				await settle();
				page.hide();
				vi.advanceTimersByTime(1000);
				fake.allowResume = false;
				page.show();
				await settle();
				expect(fake.state).toBe('suspended');
				fake.allowResume = true;
				target.dispatchEvent(new Event('touchend'));
				await settle();
				expect(fake.state).toBe('running');
			} finally {
				vi.useRealTimers();
			}
		});

		it('stops listening on dispose', async () => {
			const { e, fake, target, page } = locked();
			e.play('crunch');
			e.dispose();
			const before = fake.resumes;
			target.dispatchEvent(new Event('keydown'));
			page.hide();
			page.show();
			await settle();
			expect(fake.resumes).toBe(before);
			expect(fake.suspends).toBe(0);
		});
	});

	it('hands music the context and mixer once they exist', () => {
		const { e } = engine();
		const ready = vi.fn();
		e.whenReady(ready);
		expect(ready).not.toHaveBeenCalled();
		e.play('thud');
		expect(ready).toHaveBeenCalledOnce();
		const late = vi.fn();
		e.whenReady(late);
		expect(late).toHaveBeenCalledOnce();
	});

	it('skips voices on a muted bus', () => {
		const { e } = engine();
		e.setVolumes({ volume: 1, musicVolume: 1, sfxVolume: 0 });
		e.play('crunch');
		expect(e.snapshot()).toMatchObject({ counts: { crunch: 1 }, sounded: 0 });
	});
});

describe('heirloom chime', () => {
	it('changes key every generation and comes back round after the cycle', () => {
		const keys = Array.from({ length: CHIME_CYCLE }, (_, i) => chimeKey(i + 1));
		expect(new Set(keys).size).toBe(CHIME_CYCLE);
		for (let g = 1; g < CHIME_CYCLE; g++) expect(chimeKey(g + 1)).not.toBe(chimeKey(g));
		expect(chimeKey(CHIME_CYCLE + 1)).toBe(chimeKey(1));
		expect(chimeKey(1)).toBe(0);
		// Within a fifth of home, so the music box stays in range.
		expect(keys.every((k) => k >= -5 && k <= 6)).toBe(true);
	});

	it('plays transposed to the key, once per minGap', () => {
		let gen = 2;
		let clock = 0;
		const fake = new FakeAudioContext();
		const e = new AudioEngine(defaults, { target: null, create: () => fake.asContext(), random: () => 0.5, clock: () => clock, key: () => chimeKey(gen) });
		e.play('heirloom-chime');
		e.play('heirloom-chime');
		expect(e.snapshot().counts['heirloom-chime']).toBe(1);
		// The first tine's fundamental is the motif's sol in generation 2's key (G, five below C).
		const first = fake.sources[0]!.frequency.value;
		clock = 10;
		gen = 1;
		e.play('heirloom-chime');
		expect(e.snapshot().counts['heirloom-chime']).toBe(2);
		const sources = fake.sources.filter((s) => s.kind === 'oscillator');
		const home = sources[sources.length - sources.length / 2]!.frequency.value;
		expect(first / home).toBeCloseTo(Math.pow(2, -5 / 12), 3);
	});
});

describe('jingle ladder', () => {
	const def = { window: 0.6, steps: 12, jitter: 0.015 };
	it('climbs a semitone per quick repeat and resets after a pause', () => {
		const l = new Ladder();
		expect(l.next(def, 0)).toBe(1);
		expect(l.next(def, 0.1)).toBeCloseTo(Math.pow(2, 1 / 12));
		expect(l.next(def, 0.2)).toBeCloseTo(Math.pow(2, 2 / 12));
		expect(l.next(def, 2)).toBe(1);
	});

	it('tops out at an octave', () => {
		const l = new Ladder();
		let p = 1;
		for (let i = 0; i < 30; i++) p = l.next(def, i * 0.1);
		expect(p).toBeCloseTo(2);
	});
});

describe('spatial pan', () => {
	it('pans by x relative to the heir, capped and centred when unknown', () => {
		const heir = { x: 5, y: 0, z: 0 };
		expect(panFor({ x: 5, y: 0, z: 9 }, heir)).toBe(0);
		expect(panFor({ x: 5 + PAN_RANGE / 2, y: 0, z: 0 }, heir)).toBeCloseTo(MAX_PAN / 2);
		expect(panFor({ x: -100, y: 0, z: 0 }, heir)).toBe(-MAX_PAN);
		expect(panFor(undefined, heir)).toBe(0);
		expect(panFor({ x: 9, y: 0, z: 0 }, null)).toBe(0);
	});
});

describe('audio system', () => {
	function setup() {
		const storage = new MemoryStorage();
		const bus = new EventBus<GameEvents>();
		const ctx = {
			bus,
			settings: new SettingsStore(storage, bus),
			time: new GameTime(60),
			entities: new Entities(),
			rng: new Rng(1),
			debug: new Debug(),
			kingdom: { get: () => ({ generation: 1 }) },
		} as unknown as GameContext;
		const audio = createAudioSystem();
		audio.init(ctx);
		type Snap = ReturnType<AudioEngine['snapshot']>;
		return { ctx, bus, audio, state: () => ctx.debug.snapshot().audio as Snap };
	}

	it('plays fx:sound cues and counts them', () => {
		const t = setup();
		t.bus.emit('fx:sound', { cue: 'crunch', position: { x: 1, y: 0, z: 0 }, strength: 2 });
		t.bus.emit('fx:sound', { cue: 'jingle' });
		expect(t.state().counts).toEqual({ crunch: 1, jingle: 1 });
		t.audio.dispose!();
	});

	it('hears the moments juice does not: chests, the chime, tells, the sword, menus', () => {
		const t = setup();
		const at = { x: 0, y: 0, z: 0 };
		t.bus.emit('chest:opened', { chestId: 'c', kind: 'inherited', roomId: 'village', position: at });
		t.bus.emit('note:shown', { text: 'hi', author: 'Gran' });
		t.bus.emit('chest:opened', { chestId: 'd', kind: 'normal', roomId: 'village', position: at });
		t.bus.emit('enemy:spawned', { id: 'r1', kind: 'rusher', roomId: 'village', position: at });
		t.bus.emit('enemy:spawned', { id: 's1', kind: 'swarm', roomId: 'village', position: at });
		t.bus.emit('enemy:telegraph', { id: 'r1', position: at, durationMs: 400 });
		t.bus.emit('enemy:telegraph', { id: 's1', position: at, durationMs: 700 });
		t.bus.emit('player:attack', { origin: at, direction: at, radius: 1, damage: 1, knockback: 1 });
		t.bus.emit('game:paused', {});
		expect(t.state().counts).toEqual({ 'chest-open': 2, 'heirloom-chime': 1, 'rusher-tell': 1, swing: 1, 'ui-open': 1 });
		expect(t.state().unknown).toEqual([]);
		t.audio.dispose!();
	});

	it('marks the run\'s story beats: a fall, the next heir, a room won, a heart back', () => {
		const t = setup();
		const at = { x: 0, y: 0, z: 0 };
		t.bus.emit('enemy:spawned', { id: 'r1', kind: 'rusher', roomId: 'village', position: at });
		t.bus.emit('enemy:spawned', { id: 'r2', kind: 'rusher', roomId: 'village', position: at });
		t.bus.emit('enemy:died', { id: 'r1', kind: 'rusher', roomId: 'village', position: at });
		expect(t.state().counts['room-clear']).toBeUndefined();
		t.bus.emit('enemy:died', { id: 'r2', kind: 'rusher', roomId: 'village', position: at });
		t.bus.emit('player:healed', { amount: 1, hearts: 3, maxHearts: 3 });
		t.bus.emit('player:died', { position: at, roomId: 'village', sourceId: 'r3' });
		t.bus.emit('generation:started', { generation: 2, heirName: 'Jory', changedRooms: [] });
		expect(t.state().counts).toEqual({ 'room-clear': 1, heal: 1, fallen: 1, 'new-heir': 1 });
		t.audio.dispose!();
	});

	it('leaves the guardian\'s fight to its own ending cues, and forgets a room\'s enemies on exit', () => {
		const t = setup();
		const at = { x: 0, y: 0, z: 0 };
		t.bus.emit('guardian:encountered', { guardianId: 'stag', roomId: 'village', disposition: 'hostile', generation: 1 });
		t.bus.emit('enemy:spawned', { id: 'g', kind: 'stag', roomId: 'village', position: at });
		t.bus.emit('enemy:died', { id: 'g', kind: 'stag', roomId: 'village', position: at });
		t.bus.emit('room:exited', { roomId: 'village' });
		t.bus.emit('enemy:spawned', { id: 'r1', kind: 'rusher', roomId: 'village', position: at });
		t.bus.emit('room:exited', { roomId: 'village' });
		t.bus.emit('enemy:died', { id: 'r1', kind: 'rusher', roomId: 'village', position: at });
		expect(t.state().counts['room-clear']).toBeUndefined();
		t.audio.dispose!();
	});

	it('glints coins left on the ground near the heir, every few seconds, until they are picked up', () => {
		const t = setup();
		t.ctx.entities.player = { position: { x: 0, y: 0, z: 0 } } as never;
		const glints = () => t.state().counts['coin-glint'] ?? 0;
		const wait = (s: number) => {
			t.ctx.time.elapsed += s;
			t.audio.frame!(0, 0);
		};
		t.bus.emit('loot:dropped', { dropId: 'far', position: { x: GLINT_RANGE + 2, y: 0, z: 0 }, value: 1, sourceId: 'pot' });
		wait(GLINT_EVERY + 0.1);
		expect(glints()).toBe(0);
		t.bus.emit('loot:dropped', { dropId: 'near', position: { x: 2, y: 0, z: 0 }, value: 2, sourceId: 'pot' });
		wait(1);
		expect(glints(), 'the spill sparkles first').toBe(0);
		wait(GLINT_EVERY);
		expect(glints()).toBe(1);
		wait(0.5);
		expect(glints()).toBe(1);
		t.bus.emit('loot:picked', { dropId: 'near', value: 1, pouch: 1, position: { x: 2, y: 0, z: 0 } });
		wait(GLINT_EVERY + 0.1);
		expect(glints(), 'one coin of the spill is still there').toBe(2);
		t.bus.emit('loot:picked', { dropId: 'near', value: 1, pouch: 2, position: { x: 2, y: 0, z: 0 } });
		wait(GLINT_EVERY + 0.1);
		expect(glints()).toBe(2);
		t.audio.dispose!();
	});

	it('stops glinting when the heir falls and the loose coins go into the relic', () => {
		const t = setup();
		const at = { x: 0, y: 0, z: 0 };
		t.ctx.entities.player = { position: at } as never;
		t.bus.emit('loot:dropped', { dropId: 'd1', position: { x: 1, y: 0, z: 0 }, value: 3, sourceId: 'player' });
		t.bus.emit('player:died', { position: at, roomId: 'village', sourceId: 'r1' });
		t.bus.emit('relic:dropped', { relicId: 'relic-1', roomId: 'village', position: at, coins: 3 });
		for (let i = 0; i < 6; i++) {
			t.ctx.time.elapsed += GLINT_EVERY + 0.1;
			t.audio.frame!(0, 0);
		}
		expect(t.state().counts['coin-glint'] ?? 0).toBe(0);
		t.audio.dispose!();
	});

	it('follows settings and ducks music under nested cinematics', () => {
		const t = setup();
		t.ctx.settings.set({ musicVolume: 0.3, sfxVolume: 0.45 });
		expect(t.state().buses).toMatchObject({ master: 0.8, music: 0.3, sfx: 0.5, ducked: false });
		t.bus.emit('cinematic:started', { id: 'a' });
		t.bus.emit('cinematic:started', { id: 'b' });
		t.bus.emit('cinematic:ended', { id: 'a' });
		expect(t.state().buses.ducked).toBe(true);
		t.bus.emit('cinematic:ended', { id: 'b' });
		expect(t.state().buses.ducked).toBe(false);
		t.audio.dispose!();
	});
});
