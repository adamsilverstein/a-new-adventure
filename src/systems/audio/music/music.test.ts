import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it, vi } from 'vitest';
import { CHORUS_WET, CLEAR_HANDOVER, ECHO_WET, Music, PAUSED_LEVEL } from '.';
import { makeNoise, Synth } from '../synth';
import { marimba, mbira } from './instruments';
import { FakeAudioContext } from '../fake-context';
import { Mixer } from '../mixer';
import { MUSIC_SAMPLE_URLS, SampleBank, sampleBank } from '../samples/bank';
import { MusicDirector } from './director';
import { CALM_VILLAGE, layerGains, type MusicState } from './mix';
import type { STEMS } from './score';
import { LOOP_BEATS, SCORE, secondsPerBeat } from './score';
import { LOOKAHEAD, notesBetween, Sequencer, type ScheduledNote } from './sequencer';

const forest: MusicState = { ...CALM_VILLAGE, area: 'forest' };

describe('layer gains', () => {
	it('gives each game state its own mix', () => {
		const silent = { riverBed: 0, riverGuest: 0, guardianBed: 0, stagGuest: 0, trollGuest: 0 };
		expect(layerGains(CALM_VILLAGE)).toEqual({ pad: 0.8, melody: 1, waltz: 0.9, explore: 0, river: 0, combat: 0, ...silent });
		expect(layerGains(forest)).toMatchObject({ explore: 1, waltz: 0, combat: 0 });
		expect(layerGains(forest).melody).toBeLessThan(0.5);
		const fight = layerGains({ ...forest, enemies: 3 });
		expect(fight.combat).toBe(1);
		expect(fight.melody).toBeLessThan(layerGains(forest).melody);
		expect(layerGains({ ...CALM_VILLAGE, enemies: 1 })).toMatchObject({ combat: 1, waltz: 0.5 });
		expect(layerGains({ ...forest, guardian: true })).toEqual({ pad: 1, melody: 0, waltz: 0, explore: 0.6, river: 0, combat: 1, ...silent });
		// The river (#283): its own falling ripple in place of the forest's arpeggio, and in place of it in the troll's fight.
		const river: MusicState = { ...CALM_VILLAGE, area: 'river' };
		expect(layerGains(river)).toMatchObject({ river: 1, explore: 0, waltz: 0, combat: 0 });
		expect(layerGains(river).melody).toBeLessThan(layerGains(forest).melody);
		expect(layerGains({ ...river, guardian: true })).toMatchObject({ river: 0.6, explore: 0, combat: 1 });
		expect(layerGains(forest).river).toBe(0);
		expect(layerGains({ ...forest, enemies: 2, mourning: true })).toEqual({ pad: 0.6, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, ...silent });
		// The recorded blend (#474) plays only at the river at peace, and alone; a fight there goes back to the code-built mix.
		expect(layerGains(river, true)).toEqual({ pad: 0, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, ...silent, riverBed: 1, riverGuest: 1 });
		expect(layerGains({ ...river, enemies: 2 }, true)).toEqual(layerGains({ ...river, enemies: 2 }));
		// A guardian's fight is the recorded guitar and drums, with the violin for the Old Stag and the clarinet for the troll.
		const code = { pad: 0, melody: 0, waltz: 0, explore: 0, river: 0, riverBed: 0, riverGuest: 0, combat: 1, guardianBed: 1 };
		const stag = layerGains({ ...forest, guardian: true }, true);
		expect(stag).toMatchObject({ ...code, trollGuest: 0 });
		expect(stag.stagGuest).toBeGreaterThan(0);
		expect(layerGains({ ...river, guardian: true }, true)).toEqual({ ...code, stagGuest: 0, trollGuest: 1 });
		expect(layerGains({ ...river, guardian: true, mourning: true }, true)).toEqual(layerGains({ ...river, mourning: true }));
		expect(layerGains(forest, true)).toEqual(layerGains(forest));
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
		// Every stem's notes land on the same grid: whole multiples of an eighth, or of a triplet eighth for the river's recorded guitar (#474).
		for (const n of after) {
			const grid = n.stem === 'riverBed' ? 3 : n.stem === 'riverGuest' ? 6 : 2;
			expect(Math.abs(((n.beat * grid) % 1) - Math.round((n.beat * grid) % 1))).toBeLessThan(1e-6);
		}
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

	it('rests the klezmer guest on every other pass of the river, while the guitar plays on (#474)', () => {
		const count = (stem: 'riverBed' | 'riverGuest', loop: number) => notesBetween(SCORE[stem], loop * LOOP_BEATS, (loop + 1) * LOOP_BEATS).length;
		expect([0, 1, 2, 3].map((l) => count('riverGuest', l) > 0)).toEqual([true, false, true, false]);
		expect(count('riverBed', 1)).toBe(count('riverBed', 0));
	});

	it('gives a guardian\'s guest four bars in every eight, on every pass, over a guitar that never rests (#474)', () => {
		const bars = (stem: 'guardianBed' | 'stagGuest' | 'trollGuest', loop: number) => [...new Set(notesBetween(SCORE[stem], loop * LOOP_BEATS, (loop + 1) * LOOP_BEATS).map((n) => Math.floor(n.beat / 3) % 16))].sort((a, b) => a - b);
		for (const loop of [0, 1]) {
			expect(bars('guardianBed', loop)).toHaveLength(16);
			for (const guest of ['stagGuest', 'trollGuest'] as const) expect(bars(guest, loop)).toEqual([0, 1, 2, 3, 8, 9, 10, 11]);
		}
	});

	it('keeps the guardians in the river\'s mode, one note at a time for the guest (#474)', () => {
		const freygish = new Set([0, 1, 4, 5, 7, 8, 10]);
		for (const stem of ['guardianBed', 'stagGuest', 'trollGuest'] as const) {
			for (const n of SCORE[stem]) expect(freygish.has(((n.note % 12) + 12) % 12), `${stem} beat ${n.beat} note ${n.note}`).toBe(true);
		}
		for (const stem of ['stagGuest', 'trollGuest'] as const) {
			const notes = SCORE[stem];
			for (let i = 1; i < notes.length; i++) expect(notes[i]!.beat, `${stem} beat ${notes[i]!.beat}`).toBeGreaterThanOrEqual(notes[i - 1]!.beat + notes[i - 1]!.dur);
		}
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

	it('puts a chorus and an echo on the guitars (#262)', () => {
		const ac = new FakeAudioContext();
		new Music(ac as unknown as BaseAudioContext, new Mixer(ac as unknown as BaseAudioContext, DEFAULT_SETTINGS), { noise: () => 0.5 });
		expect(ac.gains.some((g) => g.gain.value === CHORUS_WET)).toBe(true);
		expect(ac.gains.some((g) => g.gain.value === ECHO_WET)).toBe(true);
	});

	it('switches to the recorded instruments when the last one loads, even on a later retry (#474)', async () => {
		const load = vi.spyOn(SampleBank.prototype, 'loadMusic').mockResolvedValue();
		const ready = vi.spyOn(SampleBank.prototype, 'musicReady', 'get').mockReturnValue(false);
		try {
			const fake = new FakeAudioContext();
			const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { noise: () => 0.5 });
			music.setState({ ...CALM_VILLAGE, area: 'river' }, 0);
			await Promise.resolve();
			music.update(0);
			expect(music.targetGains()).toMatchObject({ river: 1, riverBed: 0, riverGuest: 0 });
			ready.mockReturnValue(true);
			music.update(0.1);
			expect(music.recorded).toBe(true);
			expect(music.targetGains()).toMatchObject({ river: 0, riverBed: 1, riverGuest: 1 });
		} finally {
			load.mockRestore();
			ready.mockRestore();
		}
	});

	it('never fetches the recorded instruments when told not to, so a "before" render stays code-built (#474)', () => {
		const load = vi.spyOn(SampleBank.prototype, 'loadMusic').mockResolvedValue();
		try {
			const fake = new FakeAudioContext();
			const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { noise: () => 0.5, recorded: false });
			music.setState({ ...CALM_VILLAGE, area: 'river' }, 0);
			expect(load).not.toHaveBeenCalled();
			const asks = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { noise: () => 0.5 });
			asks.setState({ ...CALM_VILLAGE, area: 'river' }, 0);
			expect(load).toHaveBeenCalledOnce();
		} finally {
			load.mockRestore();
		}
	});
});

describe('the fight layer (#256)', () => {
	const combatBars = () => {
		const bars = new Map<number, string[]>();
		for (const n of SCORE.combat) {
			const bar = Math.floor(n.beat / 3);
			bars.set(bar, [...(bars.get(bar) ?? []), `${n.beat % 3}:${n.drum ?? (n.note < -24 ? 'bass' : 'bar')}`]);
		}
		return [...bars.values()].map((b) => b.sort().join(' '));
	};

	it('varies bar to bar, with a fill closing every four-bar phrase', () => {
		const bars = combatBars();
		expect(bars).toHaveLength(16);
		expect(new Set(bars).size).toBeGreaterThanOrEqual(5);
		const fills = [3, 7, 11, 15];
		for (const i of fills) {
			expect(bars.filter((b, j) => b === bars[i] && !fills.includes(j))).toHaveLength(0);
			const late = SCORE.combat.filter((n) => Math.floor(n.beat / 3) === i && n.beat % 3 >= 1);
			expect(late.filter((n) => n.drum === 'tom' || (!n.drum && n.note >= -24)).length).toBeGreaterThanOrEqual(3);
		}
	});

	function setup() {
		const fake = new FakeAudioContext();
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { noise: () => 0.5 });
		const played: ScheduledNote[] = [];
		const play = (music as unknown as { play: (n: ScheduledNote) => void }).play.bind(music);
		(music as unknown as { play: (n: ScheduledNote) => void }).play = (n) => {
			played.push(n);
			play(n);
		};
		const run = (until: number) => {
			for (let t = fake.currentTime; t <= until; t += 1 / 60) {
				fake.currentTime = t;
				music.update(t);
			}
		};
		const combat = (from = 0, to = Infinity) => played.filter((n) => n.stem === 'combat' && n.time >= from && n.time < to);
		music.setState(forest, 0);
		return { fake, music, run, combat };
	}
	const fromScore = (n: ScheduledNote) => SCORE.combat.includes(n.note);

	it('comes in on an accent and a one-bar climb into the groove', () => {
		const t = setup();
		t.run(5);
		t.music.setState({ ...forest, enemies: 3 }, t.fake.currentTime);
		const start = t.fake.currentTime;
		t.run(start + 6);
		const notes = t.combat();
		const accent = notes[0]!;
		expect(accent.note.drum).toBe('kick');
		expect(accent.note.vel).toBe(1);
		expect(fromScore(accent)).toBe(false);
		expect(accent.time - start).toBeLessThan(0.5);
		const groove = notes.find(fromScore)!;
		// The loop picks up on a downbeat after at least a bar of climb.
		expect(groove.beat % 3).toBe(0);
		expect(groove.beat - accent.beat).toBeGreaterThanOrEqual(3);
		const climb = notes.filter((n) => n.time > accent.time && n.time < groove.time);
		expect(climb.every((n) => !fromScore(n))).toBe(true);
		const toms = climb.filter((n) => n.note.drum === 'tom').map((n) => n.note.vel);
		expect(toms.length).toBeGreaterThanOrEqual(5);
		expect(toms).toEqual([...toms].sort((a, b) => a - b));
	});

	it('rolls into the room-clear cue when the last enemy dies, then stops', () => {
		const t = setup();
		t.music.setState({ ...forest, enemies: 2 }, 0);
		t.run(8);
		const death = t.fake.currentTime;
		t.music.setState(forest, death, true);
		t.run(death + 4);
		// Only what was already handed out plays from the loop; then the roll, swelling into the cue.
		expect(t.combat(death + LOOKAHEAD).filter(fromScore)).toHaveLength(0);
		const roll = t.combat(death).filter((n) => !fromScore(n));
		expect(roll.map((n) => n.note.drum)).toEqual(['tom', 'tom', 'tom', 'tom']);
		expect(roll.map((n) => n.note.vel)).toEqual([...roll.map((n) => n.note.vel)].sort((a, b) => a - b));
		expect(Math.max(...roll.map((n) => n.time))).toBeLessThan(death + CLEAR_HANDOVER);
	});

	it('keeps only the drums of the fight layer under a guardian on the recorded guitar, through the fade after it (#474)', () => {
		const load = vi.spyOn(SampleBank.prototype, 'loadMusic').mockResolvedValue();
		const ready = vi.spyOn(SampleBank.prototype, 'musicReady', 'get').mockReturnValue(true);
		try {
			const t = setup();
			t.run(5);
			t.music.setState({ ...forest, guardian: true }, t.fake.currentTime);
			t.run(20);
			t.music.setState(forest, t.fake.currentTime);
			t.run(24);
			const notes = t.combat(5);
			expect(notes.some((n) => n.note.drum)).toBe(true);
			// The pitched notes left are the lift's, on the guitar.
			const pitched = notes.filter((n) => !n.note.drum);
			expect(pitched.length).toBeGreaterThan(3);
			expect(pitched.every((n) => n.note.inst === 'guitar' && !fromScore(n))).toBe(true);
			// An ordinary fight gets its bass and marimba back.
			t.music.setState({ ...forest, enemies: 2 }, t.fake.currentTime);
			t.run(34);
			expect(t.combat(24).some((n) => fromScore(n) && !n.note.drum)).toBe(true);
		} finally {
			load.mockRestore();
			ready.mockRestore();
		}
	});

	it('hands a guardian fight over to the recorded guitar when the last instrument loads during it (#474)', () => {
		const load = vi.spyOn(SampleBank.prototype, 'loadMusic').mockResolvedValue();
		const ready = vi.spyOn(SampleBank.prototype, 'musicReady', 'get').mockReturnValue(false);
		try {
			const t = setup();
			t.music.setState({ ...forest, guardian: true }, 0);
			t.run(10);
			expect(t.music.targetGains()).toMatchObject({ pad: 1, explore: 0.6, guardianBed: 0 });
			expect(t.combat().some((n) => fromScore(n) && !n.note.drum)).toBe(true);
			ready.mockReturnValue(true);
			t.run(20);
			expect(t.music.targetGains()).toMatchObject({ pad: 0, explore: 0, combat: 1, guardianBed: 1 });
			expect(t.combat(10 + LOOKAHEAD + 0.1).every((n) => n.note.drum)).toBe(true);
		} finally {
			load.mockRestore();
			ready.mockRestore();
		}
	});

	it('drops the rest of the marimba climb when the last instrument loads during the lift (#474)', () => {
		const load = vi.spyOn(SampleBank.prototype, 'loadMusic').mockResolvedValue();
		const ready = vi.spyOn(SampleBank.prototype, 'musicReady', 'get').mockReturnValue(false);
		try {
			const t = setup();
			t.run(5);
			const start = t.fake.currentTime;
			t.music.setState({ ...forest, guardian: true }, start);
			t.run(start + 0.8);
			expect(t.combat(start).some((n) => !n.note.drum)).toBe(true);
			ready.mockReturnValue(true);
			const loaded = t.fake.currentTime;
			t.run(start + 6);
			// What was already handed out plays; after that only the climb's toms carry on, into the groove's drums.
			const after = t.combat(loaded + LOOKAHEAD);
			expect(after.filter((n) => !n.note.drum)).toEqual([]);
			expect(after.some((n) => n.note.drum === 'tom' && !fromScore(n))).toBe(true);
			expect(after.some(fromScore)).toBe(true);
		} finally {
			load.mockRestore();
			ready.mockRestore();
		}
	});

	it.each([
		['the Old Stag', 'forest', 'stagGuest', 'vln-'],
		['the troll', 'river', 'trollGuest', 'clar-'],
	] as const)('starts recorded notes on the guitar and the guest of %s, and the guest lets go first at a death (#474)', (_, area, guest, prefix) => {
		const fake = new FakeAudioContext();
		const ac = fake.asContext();
		const bank = sampleBank(ac);
		const ids = new Map<unknown, string>();
		for (const id of Object.keys(MUSIC_SAMPLE_URLS)) {
			const buf = ac.createBuffer(1, 16_000, 8000);
			bank.set(id, buf);
			ids.set(buf, id);
		}
		const music = new Music(ac, new Mixer(ac, DEFAULT_SETTINGS), { noise: () => 0.5 });
		const state: MusicState = { ...CALM_VILLAGE, area, guardian: true };
		music.setState(state, 0);
		for (let t = 0; t < 8; t += 1 / 60) {
			fake.currentTime = t;
			music.update(t);
		}
		/** The recordings started on a stem: each source goes through its own envelope into the stem's gain. */
		const started = (stem: 'guardianBed' | typeof guest) =>
			fake.sources.filter((s) => s.started !== null && s.outputs.some((env) => env.outputs.includes(music.stems[stem] as never))).map((s) => ids.get(s.buffer));
		expect(started('guardianBed').length).toBeGreaterThan(10);
		expect(started('guardianBed').every((id) => id?.startsWith('gtr-'))).toBe(true);
		// The vibrato's oscillators drive the pitch, not the stem, so every source here is a recording.
		expect(started(guest).length).toBeGreaterThan(4);
		expect(started(guest).every((id) => id?.startsWith(prefix))).toBe(true);

		const guestFade = vi.spyOn(music.stems[guest].gain, 'setTargetAtTime');
		const bedFade = vi.spyOn(music.stems.guardianBed.gain, 'setTargetAtTime');
		music.setState({ ...state, mourning: true }, 8);
		expect(guestFade).toHaveBeenCalledWith(0, 8, 0.25);
		expect(bedFade).toHaveBeenCalledWith(0, 8, 0.8);
	});

	it('just fades when the heir leaves mid-fight', () => {
		const t = setup();
		t.music.setState({ ...forest, enemies: 2 }, 0);
		t.run(8);
		const exit = t.fake.currentTime;
		t.music.setState(forest, exit);
		t.run(exit + 4);
		expect(t.combat(exit + LOOKAHEAD).every(fromScore)).toBe(true);
	});

	it('marks the last death in a room as a clear, but not leaving it or a guardian fight', () => {
		const bus = new EventBus<GameEvents>();
		const clears: boolean[] = [];
		new MusicDirector(bus, (_, cleared) => clears.push(!!cleared));
		const at = { x: 0, y: 0, z: 0 };
		const spawn = (id: string) => bus.emit('enemy:spawned', { id, kind: 'rusher', roomId: 'r', position: at });
		const die = (id: string) => bus.emit('enemy:died', { id, kind: 'rusher', roomId: 'r', position: at });
		spawn('a');
		spawn('b');
		die('a');
		die('b');
		expect(clears).toEqual([false, false, false, true]);
		clears.length = 0;
		spawn('c');
		bus.emit('room:exited', { roomId: 'r' });
		expect(clears).toEqual([false, false]);
		clears.length = 0;
		bus.emit('guardian:encountered', { guardianId: 'stag', roomId: 'g', disposition: 'friendly', generation: 1 });
		spawn('d');
		die('d');
		expect(clears).toEqual([false, false]);
	});
});
