import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it } from 'vitest';
import { FakeAudioContext } from '../fake-context';
import { Mixer } from '../mixer';
import { layerGains } from './layers';
import { MusicPlayer } from './player';
import { BEATS_PER_BAR, buildScore, LOOP_BEATS, PASS_CYCLE } from './score';
import { Sequencer } from './sequencer';

describe('layer gains', () => {
	it('plays the tune at home, the harp in the forest, and drums over either in a fight', () => {
		expect(layerGains({ area: 'village', enemies: 0, guardian: false })).toEqual({ base: 0.8, village: 1, forest: 0, combat: 0 });
		expect(layerGains({ area: 'forest', enemies: 0, guardian: false })).toEqual({ base: 0.7, village: 0, forest: 1, combat: 0 });
		expect(layerGains({ area: 'village', enemies: 2, guardian: false })).toEqual({ base: 0.8, village: 0.45, forest: 0, combat: 1 });
		expect(layerGains({ area: 'forest', enemies: 1, guardian: false })).toEqual({ base: 0.7, village: 0, forest: 0.45, combat: 1 });
		expect(layerGains({ area: 'forest', enemies: 0, guardian: true })).toEqual({ base: 0.6, village: 0, forest: 0.25, combat: 1 });
	});
});

describe('score', () => {
	const score = buildScore();

	it('fills every bar of every stem, and the tune is three beats a bar', () => {
		for (const layer of ['base', 'village', 'forest', 'combat'] as const) {
			const bars = new Set(score.filter((e) => e.layer === layer && e.voice !== 'flute').map((e) => Math.floor(e.beat / BEATS_PER_BAR)));
			expect(bars.size, layer).toBe(LOOP_BEATS / BEATS_PER_BAR);
		}
		const tune = score.filter((e) => e.voice === 'musicBox' && e.passes?.[0] === 0);
		expect(tune.reduce((sum, e) => sum + e.dur, 0)).toBe(LOOP_BEATS);
	});

	it('varies the tune over the pass cycle', () => {
		const passes = new Set(score.flatMap((e) => e.passes ?? []));
		expect([...passes].sort()).toEqual(Array.from({ length: PASS_CYCLE }, (_, i) => i));
	});
});

describe('sequencer', () => {
	it('returns each note once, in order, across loop passes', () => {
		const seq = new Sequencer(buildScore());
		seq.start(0);
		const times: number[] = [];
		for (let now = 0; now < seq.loopSeconds * 2.5; now += 1 / 60) times.push(...seq.due(now, 0.4).map((s) => s.time));
		expect(times).toEqual([...times].sort((a, b) => a - b));
		const perPass = buildScore().filter((e) => !e.passes || e.passes.includes(0)).length;
		expect(times.filter((t) => t < seq.loopSeconds).length).toBe(perPass);
	});

	it('keeps every stem on the same beat after a stall', () => {
		const seq = new Sequencer(buildScore());
		seq.start(0);
		seq.due(0, 0.4);
		// The tab was hidden for a while: nothing was scheduled.
		const now = seq.loopSeconds * 3 + 7.3;
		const due = seq.due(now, 3);
		expect(due[0]!.time).toBeGreaterThanOrEqual(now);
		expect(due[0]!.pass).toBe(3);
		// Each event lands on the score's grid, so base, tune and harp still line up bar by bar.
		for (const s of due) {
			const beat = (s.time - s.pass * seq.loopSeconds) / seq.beatSeconds;
			expect(beat).toBeCloseTo(s.event.beat, 6);
		}
		const barStarts = due.filter((s) => s.event.beat % BEATS_PER_BAR === 0);
		const layersAtFirstBar = new Set(barStarts.filter((s) => s.time === barStarts[0]!.time).map((s) => s.event.layer));
		expect(layersAtFirstBar).toEqual(new Set(['base', 'village', 'forest', 'combat']));
	});
});

describe('music player', () => {
	function setup(musicVolume = 0.7) {
		const fake = new FakeAudioContext();
		const mixer = new Mixer(fake.asContext(), { ...DEFAULT_SETTINGS, musicVolume });
		const player = new MusicPlayer();
		player.attach(fake.asContext(), mixer, 0);
		return { fake, player };
	}

	it('crossfades the stems towards the new state', () => {
		const { player } = setup();
		player.setState({ area: 'forest', enemies: 1, guardian: false });
		expect(player.snapshot().targets).toEqual({ base: 0.7, village: 0, forest: 0.45, combat: 1 });
	});

	it('schedules notes while audible and nothing at zero music volume', () => {
		const loud = setup();
		loud.player.tick(2);
		expect(loud.player.scheduled).toBeGreaterThan(0);
		const quiet = setup(0);
		quiet.player.tick(2);
		expect(quiet.player.scheduled).toBe(0);
	});

	it('builds only the stems that can be heard', () => {
		const { player } = setup();
		player.tick(4);
		// In the village the harp and drums are silent from the start, so only base and tune notes are built.
		const beats = 4 / player.sequencer.beatSeconds;
		const heard = buildScore().filter((e) => (e.layer === 'base' || e.layer === 'village') && e.beat < beats && (!e.passes || e.passes.includes(0)));
		expect(player.scheduled).toBe(heard.length);
	});
});
