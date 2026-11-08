import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it } from 'vitest';
import { Music, PAUSED_LEVEL, ROOM_WET } from '.';
import { makeNoise, Synth } from '../synth';
import { marimba, mbira } from './instruments';
import { FakeAudioContext } from '../fake-context';
import { Mixer } from '../mixer';
import { MusicDirector } from './director';
import { CALM_VILLAGE, layerGains, type MusicState } from './mix';
import type { STEMS } from './score';
import { LOOP_BEATS, SCORE, secondsPerBeat } from './score';
import { LOOKAHEAD, notesBetween, Sequencer } from './sequencer';

const forest: MusicState = { ...CALM_VILLAGE, area: 'forest' };

describe('layer gains', () => {
	it('gives each game state its own mix', () => {
		expect(layerGains(CALM_VILLAGE)).toEqual({ pad: 0.8, melody: 1, waltz: 0.9, explore: 0, combat: 0 });
		expect(layerGains(forest)).toMatchObject({ explore: 1, waltz: 0, combat: 0 });
		expect(layerGains(forest).melody).toBeLessThan(0.5);
		const fight = layerGains({ ...forest, enemies: 3 });
		expect(fight.combat).toBe(1);
		expect(fight.melody).toBeLessThan(layerGains(forest).melody);
		expect(layerGains({ ...CALM_VILLAGE, enemies: 1 })).toMatchObject({ combat: 1, waltz: 0.5 });
		expect(layerGains({ ...forest, guardian: true })).toEqual({ pad: 1, melody: 0, waltz: 0, explore: 0.6, combat: 1 });
		expect(layerGains({ ...forest, enemies: 2, mourning: true })).toEqual({ pad: 0.6, melody: 0, waltz: 0, explore: 0, combat: 0 });
	});
});

describe('sequencer', () => {
	const spb = secondsPerBeat();

	it('hands out each note once, in order, a lookahead ahead', () => {
		const seq = new Sequencer(0);
		const seen: { time: number; key: string }[] = [];
		for (let t = 0; t < 10; t += 1 / 60) for (const n of seq.update(t)) seen.push({ time: n.time, key: `${n.stem}:${n.beat}:${n.note.note}:${n.note.drum}` });
		const pads = SCORE.pad.filter((n) => n.beat * spb < 10 + LOOKAHEAD).length;
		expect(seen.filter((n) => n.key.startsWith('pad:'))).toHaveLength(pads);
		expect(new Set(seen.map((n) => n.key)).size).toBe(seen.length);
		const times = seen.map((n) => n.time);
		expect(times).toEqual([...times].sort((a, b) => a - b));
	});

	it('keeps every stem on one beat grid after a pause, without a burst', () => {
		const seq = new Sequencer(0);
		for (let t = 0; t < 5; t += 1 / 60) seq.update(t);
		// Frames stop for 20 s (a background tab), then resume.
		const after = seq.update(25);
		expect(seq.skipped).toBeGreaterThan(20);
		expect(after.every((n) => n.time >= 25)).toBe(true);
		expect(after.every((n) => n.time <= 25 + LOOKAHEAD)).toBe(true);
		// Every stem's notes land on the same grid: whole multiples of an eighth.
		for (const n of after) expect((n.beat * 2) % 1).toBeCloseTo(0, 6);
		const stems = new Set(after.map((n) => n.stem));
		const downbeat = after.find((n) => n.beat % 3 === 0);
		if (downbeat) expect(after.filter((n) => n.beat === downbeat.beat).length).toBeGreaterThan(1);
		expect(stems.size).toBeGreaterThan(0);
	});

	it('rejoins a muted stem on the shared clock', () => {
		const seq = new Sequencer(0);
		let combat = false;
		for (let t = 0; t < 7; t += 1 / 60) seq.update(t, (s) => s !== 'combat' || combat);
		combat = true;
		const notes = seq.update(7 + 1 / 60, (s) => s !== 'combat' || combat);
		const drums = [...notes, ...seq.update(8)].filter((n) => n.stem === 'combat');
		expect(drums.length).toBeGreaterThan(0);
		for (const d of drums) expect(d.time).toBeCloseTo(d.beat * spb, 9);
	});

	it('plays alternate-loop notes only on their loop', () => {
		const first = notesBetween(SCORE.melody, 0, LOOP_BEATS).length;
		const second = notesBetween(SCORE.melody, LOOP_BEATS, 2 * LOOP_BEATS).length;
		expect(first).toBeGreaterThan(second);
		expect(notesBetween(SCORE.pad, LOOP_BEATS - 0.5, LOOP_BEATS + 0.5).every((n) => n.loop === 1)).toBe(true);
	});
});

describe('music', () => {
	it('moves stem gains toward the state and reads the key once per loop', () => {
		const fake = new FakeAudioContext();
		let key = 7;
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { key: () => key });
		const target = (id: (typeof STEMS)[number]) => (music.stems[id].gain as unknown as { target: number }).target;
		expect(target('melody')).toBe(1);
		music.setState({ ...forest, enemies: 2 });
		expect(target('combat')).toBe(1);
		expect(target('waltz')).toBe(0);
		music.update(0);
		key = 2;
		music.update(0.1);
		expect(music.snapshot().key).toBe(7);
		expect(music.notes).toBeGreaterThan(0);
	});
});

describe('music keys and pause', () => {
	const bar = 3 * secondsPerBeat();
	function setup() {
		const fake = new FakeAudioContext();
		let reads = 0;
		const state = { key: 0 };
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), {
			key: () => {
				reads++;
				return state.key;
			},
		});
		const run = (until: number) => {
			for (let t = fake.currentTime; t <= until; t += 1 / 60) {
				fake.currentTime = t;
				music.update(t);
			}
		};
		return { fake, music, state, run, reads: () => reads };
	}

	it('keeps one key through the loop unless a new heir asks for the next bar', () => {
		const t = setup();
		t.run(bar * 2.5);
		expect(t.reads()).toBe(1);
		t.state.key = -5;
		t.music.rekey();
		t.run(bar * 3.5);
		expect(t.reads()).toBe(2);
		expect(t.music.snapshot().key).toBe(-5);
		t.run(bar * 6);
		expect(t.reads()).toBe(2);
	});

	it('pulls the mix down under the pause menu and keeps time', () => {
		const t = setup();
		t.run(1);
		const before = t.music.notes;
		t.music.setPaused(true);
		const out = () => (t.music as unknown as { out: { gain: { target: number } } }).out.gain.target;
		expect(out()).toBe(PAUSED_LEVEL);
		t.run(3);
		expect(t.music.notes).toBeGreaterThan(before);
		t.music.setPaused(false);
		expect(out()).toBe(1);
	});
});

describe('music director', () => {
	it('reads area, enemies, the guardian and mourning from events', () => {
		const bus = new EventBus<GameEvents>();
		const states: MusicState[] = [];
		const d = new MusicDirector(bus, (s) => states.push(s));
		const at = { x: 0, y: 0, z: 0 };
		bus.emit('room:entered', { roomId: 'forest-edge', stateId: 'base', fromRoomId: 'back-alley', doorId: null, spawn: at });
		expect(d.state.area).toBe('forest');
		bus.emit('enemy:spawned', { id: 'a', kind: 'rusher', roomId: 'forest-edge', position: at });
		bus.emit('enemy:spawned', { id: 'b', kind: 'rusher', roomId: 'forest-edge', position: at });
		expect(d.state.enemies).toBe(2);
		bus.emit('enemy:died', { id: 'a', kind: 'rusher', roomId: 'forest-edge', position: at });
		expect(d.state.enemies).toBe(1);
		bus.emit('room:exited', { roomId: 'forest-edge' });
		expect(d.state.enemies).toBe(0);
		bus.emit('guardian:encountered', { guardianId: 'stag', roomId: 'guardian-glade', disposition: 'hostile', generation: 1 });
		expect(d.state.guardian).toBe(true);
		bus.emit('guardian:yielded', { guardianId: 'stag', roomId: 'guardian-glade', position: at });
		expect(d.state.guardian).toBe(false);
		bus.emit('player:died', { position: at, roomId: 'forest-edge', sourceId: 'x' });
		expect(d.state.mourning).toBe(true);
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'B' });
		expect(d.state.mourning).toBe(false);
		bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: null, doorId: null, spawn: at });
		expect(d.state.area).toBe('village');
		expect(states.length).toBeGreaterThan(5);
		d.dispose();
	});
});

describe('instruments (#255)', () => {
	const synthOn = (ac: FakeAudioContext) => new Synth(ac as unknown as BaseAudioContext, makeNoise(ac as unknown as BaseAudioContext), ac.createGain() as unknown as AudioNode);
	const ringFor = (ac: FakeAudioContext) => Math.max(...ac.sources.filter((s) => s.kind === 'oscillator').map((s) => s.stopped! - s.started!));

	it('rings a low marimba bar longer than a high one', () => {
		const low = new FakeAudioContext();
		marimba(synthOn(low), 0, 130, 1);
		const high = new FakeAudioContext();
		marimba(synthOn(high), 0, 1046, 1);
		expect(ringFor(low)).toBeGreaterThan(ringFor(high) * 1.5);
	});

	it('brightens a harder stroke without making the fundamental much louder', () => {
		const soft = new FakeAudioContext();
		mbira(synthOn(soft), 0, 523, 0.3, 0.7);
		const hard = new FakeAudioContext();
		mbira(synthOn(hard), 0, 523, 1, 0.7);
		const peak = (ac: FakeAudioContext) => ac.gains.map((g) => g.gain.target).filter((v) => v > 0.001);
		expect(peak(hard).length).toBeGreaterThanOrEqual(peak(soft).length);
		expect(Math.max(...peak(hard))).toBeLessThan(Math.max(...peak(soft)) * 2);
	});

	it('plays the music in a room built in code', () => {
		const ac = new FakeAudioContext();
		new Music(ac as unknown as BaseAudioContext, new Mixer(ac as unknown as BaseAudioContext, DEFAULT_SETTINGS), { noise: () => 0.5 });
		expect(ac.gains.some((g) => g.gain.value === ROOM_WET)).toBe(true);
	});
});
