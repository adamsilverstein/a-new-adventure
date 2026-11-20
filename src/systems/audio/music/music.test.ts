import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it } from 'vitest';
import { CHORUS_WET, CLEAR_HANDOVER, ECHO_WET, Music, noteVoice, PAUSED_LEVEL } from '.';
import { makeNoise, Synth } from '../synth';
import { marimba, mbira } from './instruments';
import { FakeAudioContext } from '../fake-context';
import { Mixer } from '../mixer';
import { MusicDirector, ROOM_HOPS } from './director';
import { CALM_VILLAGE, depthLevel, isWounded, layerGains, type MusicState } from './mix';
import { BEATS_PER_BAR, LOOP_BEATS, SCORE, SECTION_BARS, secondsPerBeat } from './score';
import type { NoteEvent, StemId } from './score';
import { LOOKAHEAD, notesBetween, Sequencer, type ScheduledNote } from './sequencer';

const forest: MusicState = { ...CALM_VILLAGE, area: 'forest' };

describe('layer gains', () => {
	it('gives each game state its own mix', () => {
		expect(layerGains(CALM_VILLAGE)).toEqual({ pad: 0.8, melody: 1, waltz: 0.9, explore: 0, river: 0, combat: 0, harmony: 0, descant: 0, wounded: 0 });
		expect(layerGains(forest)).toMatchObject({ explore: 1, waltz: 0, combat: 0 });
		expect(layerGains(forest).melody).toBeLessThan(0.5);
		const fight = layerGains({ ...forest, enemies: 3 });
		expect(fight.combat).toBe(1);
		expect(fight.melody).toBeLessThan(layerGains(forest).melody);
		expect(layerGains({ ...CALM_VILLAGE, enemies: 1 })).toMatchObject({ combat: 1, waltz: 0.5 });
		expect(layerGains({ ...forest, guardian: true })).toMatchObject({ pad: 1, melody: 0, waltz: 0, explore: 0.6, river: 0, combat: 1 });
		// The river (#283): its own falling ripple in place of the forest's arpeggio, and in place of it in the troll's fight.
		const river: MusicState = { ...CALM_VILLAGE, area: 'river' };
		expect(layerGains(river)).toMatchObject({ river: 1, explore: 0, waltz: 0, combat: 0 });
		expect(layerGains(river).melody).toBeLessThan(layerGains(forest).melody);
		expect(layerGains({ ...river, guardian: true })).toMatchObject({ river: 0.6, explore: 0, combat: 1 });
		expect(layerGains(forest).river).toBe(0);
		expect(layerGains({ ...forest, enemies: 2, mourning: true, depth: 2, wounded: true })).toEqual({ pad: 0.6, melody: 0, waltz: 0, explore: 0, river: 0, combat: 0, harmony: 0, descant: 0, wounded: 0 });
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
		const stem: NoteEvent[] = [
			{ beat: 0, note: 0, dur: 1, vel: 1 },
			{ beat: 1, note: 2, dur: 1, vel: 1, loops: 0 },
			{ beat: 2, note: 4, dur: 1, vel: 1, loops: 1 },
		];
		expect(notesBetween(stem, 0, LOOP_BEATS).map((n) => n.note.note)).toEqual([0, 2]);
		expect(notesBetween(stem, LOOP_BEATS, 2 * LOOP_BEATS).map((n) => n.note.note)).toEqual([0, 4]);
		expect(notesBetween(SCORE.pad, LOOP_BEATS - 0.5, LOOP_BEATS + 0.5).every((n) => n.loop === 1)).toBe(true);
	});
});

describe('music', () => {
	it('moves stem gains toward the state and reads the key once per loop', () => {
		const fake = new FakeAudioContext();
		let key = 7;
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { key: () => key });
		const target = (id: StemId) => (music.stems[id].gain as unknown as { target: number }).target;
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
		const all = combatBars();
		expect(all).toHaveLength(48);
		// The drums are the same sixteen bars under each section of the form.
		const bars = all.slice(0, SECTION_BARS);
		expect(all.slice(32)).toEqual(bars);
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

describe('depth (#257)', () => {
	it('counts doors from the village to every room', () => {
		expect(ROOM_HOPS.village).toBe(0);
		expect(ROOM_HOPS['market-street']).toBe(1);
		expect(ROOM_HOPS['forest-edge']).toBe(3);
		expect(ROOM_HOPS['guardian-glade']).toBe(10);
		expect(ROOM_HOPS['willow-gate']).toBeGreaterThan(ROOM_HOPS['guardian-glade']!);
	});

	it('maps doors from the village and the generation to a level, the same every time', () => {
		expect([0, 3, 4, 7, 8, 17].map((hops) => depthLevel(hops, 1))).toEqual([0, 0, 1, 1, 2, 2]);
		// From the fourth heir on, everything is one level deeper.
		expect([0, 3, 4, 8].map((hops) => depthLevel(hops, 3))).toEqual([0, 0, 1, 2]);
		expect([0, 3, 4, 8].map((hops) => depthLevel(hops, 4))).toEqual([1, 1, 2, 2]);
		expect(depthLevel(17, 40)).toBe(2);
	});

	it('brings in the second guitar, then the high twelve-string', () => {
		const at = (depth: 0 | 1 | 2, more: Partial<MusicState> = {}) => layerGains({ ...forest, depth, ...more });
		expect(at(0)).toMatchObject({ harmony: 0, descant: 0 });
		expect(at(1).harmony).toBeGreaterThan(0);
		expect(at(1).descant).toBe(0);
		expect(at(2).harmony).toBe(at(1).harmony);
		expect(at(2).descant).toBeGreaterThan(0);
		// Depth adds; it takes nothing away.
		for (const id of ['pad', 'melody', 'waltz', 'explore', 'river', 'combat'] as const) expect(at(2)[id]).toBe(at(0)[id]);
		expect(at(2, { enemies: 2 }).harmony).toBeLessThan(at(2).harmony);
		expect(at(2, { guardian: true })).toMatchObject({ harmony: 0, descant: 0 });
	});

	it('plays the second guitar on the nylon and the high line on the twelve-string', () => {
		expect(new Set(SCORE.harmony.map((n) => noteVoice('harmony', n)))).toEqual(new Set(['nylon']));
		expect(new Set(SCORE.descant.map((n) => noteVoice('descant', n)))).toEqual(new Set(['twelve']));
		const tuneTop = Math.max(...SCORE.melody.map((n) => n.note));
		expect(Math.min(...SCORE.descant.map((n) => n.note))).toBeGreaterThanOrEqual(tuneTop);
	});

	it('follows the room and the generation in the director', () => {
		const bus = new EventBus<GameEvents>();
		const d = new MusicDirector(bus, () => {});
		const at = { x: 0, y: 0, z: 0 };
		const enter = (roomId: string) => bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: at });
		enter('village');
		expect(d.state.depth).toBe(0);
		enter('forest-edge');
		expect(d.state.depth).toBe(0);
		enter('bramble-path');
		expect(d.state.depth).toBe(1);
		enter('guardian-glade');
		expect(d.state.depth).toBe(2);
		bus.emit('run:started', { runId: 'r', generation: 4, heirName: 'D' });
		enter('village');
		expect(d.state.depth).toBe(1);
		enter('bramble-path');
		expect(d.state.depth).toBe(2);
		enter('not-a-room');
		expect(d.state.depth).toBe(1);
	});
});

describe('low health (#257)', () => {
	it('counts the last heart as wounded, but not a fallen heir', () => {
		expect(isWounded(3, 3)).toBe(false);
		expect(isWounded(1.25, 3)).toBe(false);
		expect(isWounded(1, 3)).toBe(true);
		expect(isWounded(0.25, 3.5)).toBe(true);
		expect(isWounded(0, 3)).toBe(false);
	});

	it('pulls the tune back and brings in the heartbeat', () => {
		const calm = layerGains(CALM_VILLAGE);
		const hurt = layerGains({ ...CALM_VILLAGE, wounded: true });
		expect(hurt.wounded).toBe(1);
		expect(hurt.melody).toBeLessThan(calm.melody * 0.6);
		expect(hurt.waltz).toBeLessThan(calm.waltz);
		expect(hurt.pad).toBe(calm.pad);
		expect(layerGains({ ...forest, depth: 2, wounded: true })).toMatchObject({ harmony: 0, descant: 0, explore: 1 });
		expect(layerGains({ ...forest, enemies: 2, wounded: true })).toMatchObject({ combat: 1, wounded: 1 });
		expect(layerGains({ ...forest, guardian: true, wounded: true }).wounded).toBeGreaterThan(0);
	});

	it('goes in on a hit to the last heart and out on a heal, a death or a new run', () => {
		const bus = new EventBus<GameEvents>();
		const seen: boolean[] = [];
		const d = new MusicDirector(bus, (s) => seen.push(s.wounded));
		const at = { x: 0, y: 0, z: 0 };
		const hit = (hearts: number) => bus.emit('player:damaged', { amount: 1, hearts, maxHearts: 3, sourceId: 'x', position: at });
		hit(2);
		expect(d.state.wounded).toBe(false);
		hit(1);
		expect(d.state.wounded).toBe(true);
		bus.emit('player:healed', { amount: 1, hearts: 2, maxHearts: 3 });
		expect(d.state.wounded).toBe(false);
		hit(1);
		hit(0);
		bus.emit('player:died', { position: at, roomId: 'village', sourceId: 'x' });
		expect(d.state).toMatchObject({ wounded: false, mourning: true });
		bus.emit('run:started', { runId: 'r', generation: 2, heirName: 'B' });
		hit(1);
		bus.emit('run:started', { runId: 'r2', generation: 3, heirName: 'C' });
		expect(d.state).toMatchObject({ wounded: false, mourning: false });
		expect(seen).toEqual([true, false, true, false, false, false, true, false]);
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
		return { fake, music, run, played };
	}

	it('starts the heartbeat on the next bar line of the shared clock and stops it when the heir is healed', () => {
		const t = setup();
		t.run(6);
		expect(t.played.some((n) => n.stem === 'wounded')).toBe(false);
		const hurt = t.fake.currentTime;
		t.music.setState({ ...CALM_VILLAGE, wounded: true }, hurt);
		t.run(hurt + 12);
		const beats = t.played.filter((n) => n.stem === 'wounded');
		expect(beats.length).toBeGreaterThanOrEqual(8);
		// Nothing from before the change, and the first stroke within a bar of it, on a bar line.
		expect(beats[0]!.time).toBeGreaterThanOrEqual(hurt);
		expect(beats[0]!.time - hurt).toBeLessThanOrEqual(BEATS_PER_BAR * secondsPerBeat() + LOOKAHEAD);
		const strokes = beats.filter((n) => noteVoice('wounded', n.note) === 'muted');
		expect(strokes[0]!.beat % BEATS_PER_BAR).toBe(0);
		for (const n of strokes) expect([0, 0.5]).toContain(n.beat % BEATS_PER_BAR);
		for (const n of beats) expect(n.time).toBeCloseTo(t.music.seq.timeOf(n.beat), 9);
		const healed = t.fake.currentTime;
		t.music.setState(CALM_VILLAGE, healed);
		t.run(healed + 10);
		expect(t.played.filter((n) => n.stem === 'wounded' && n.time > healed + LOOKAHEAD)).toHaveLength(0);
		const target = (id: StemId) => (t.music.stems[id].gain as unknown as { target: number }).target;
		expect(target('wounded')).toBe(0);
		expect(target('melody')).toBe(1);
	});
});

describe('the whole loop (#257)', () => {
	const run = (seconds: number) => {
		const fake = new FakeAudioContext();
		let seed = 1;
		const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { noise });
		music.setState({ ...CALM_VILLAGE, area: 'forest', depth: 2, enemies: 2, wounded: true }, 0);
		const played: ScheduledNote[] = [];
		const play = (music as unknown as { play: (n: ScheduledNote) => void }).play.bind(music);
		(music as unknown as { play: (n: ScheduledNote) => void }).play = (n) => {
			played.push(n);
			play(n);
		};
		for (let t = 0; t <= seconds; t += 1 / 60) {
			fake.currentTime = t;
			music.update(t);
		}
		return { fake, music, played };
	};
	const loop = LOOP_BEATS * secondsPerBeat();

	it('schedules the same notes every time it is run', () => {
		const key = (n: ScheduledNote) => `${n.stem}:${n.beat}:${n.note.note}:${n.time}`;
		expect(run(50).played.map(key)).toEqual(run(50).played.map(key));
	});

	it('plays the second pass exactly one loop after the first, and stops every voice it starts', () => {
		const t = run(loop + 30);
		const first = t.played.filter((n) => n.beat < 24 && !n.note.drum && n.beat >= 6);
		const again = t.played.filter((n) => n.beat >= LOOP_BEATS + 6 && n.beat < LOOP_BEATS + 24 && !n.note.drum);
		expect(again.map((n) => [n.stem, n.note.note, n.time - loop])).toEqual(first.map((n) => [n.stem, n.note.note, expect.closeTo(n.time, 9)]));
		// No voice is left running: each has a stop, and none outlives its note by more than a string rings.
		const sources = t.fake.sources.filter((s) => s.started !== null && s.started > 1);
		expect(sources.length).toBeGreaterThan(500);
		for (const s of sources) {
			expect(s.stopped).not.toBeNull();
			expect(s.stopped! - s.started!).toBeLessThan(9);
		}
		// Across the repeat, no more voices are sounding than across the section changes inside the loop.
		const sounding = (at: number) => sources.filter((s) => s.started! < at && s.stopped! > at).length;
		const section = SECTION_BARS * BEATS_PER_BAR * secondsPerBeat();
		expect(sounding(t.music.seq.timeOf(LOOP_BEATS))).toBeLessThanOrEqual(Math.max(sounding(t.music.seq.timeOf(0) + section), sounding(t.music.seq.timeOf(0) + 2 * section)) + 2);
	});

	it('reads the key at each section, not once every two minutes', () => {
		const fake = new FakeAudioContext();
		let reads = 0;
		const music = new Music(fake.asContext(), new Mixer(fake.asContext(), DEFAULT_SETTINGS), { key: () => (reads++, 0) });
		for (let t = 0; t <= 45; t += 1 / 60) {
			fake.currentTime = t;
			music.update(t);
		}
		expect(reads).toBe(2);
	});
});
