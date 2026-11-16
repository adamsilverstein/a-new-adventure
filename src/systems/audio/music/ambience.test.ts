import { DEFAULT_SETTINGS } from '@core/settings';
import { describe, expect, it } from 'vitest';
import { FakeAudioContext } from '../fake-context';
import { Mixer } from '../mixer';
import { RIVER_FIGHT_LEVEL, RIVER_LEVEL, riverLevel, RiverBed } from './ambience';
import { CALM_VILLAGE, type MusicState } from './mix';

const river: MusicState = { ...CALM_VILLAGE, area: 'river' };

describe('the river bed (#283)', () => {
	it('plays in the river only, lower under a fight, and not while mourning', () => {
		expect(riverLevel(river)).toBe(RIVER_LEVEL);
		expect(riverLevel({ ...river, guardian: true })).toBeCloseTo(RIVER_LEVEL * RIVER_FIGHT_LEVEL);
		expect(riverLevel({ ...river, enemies: 2 })).toBeCloseTo(RIVER_LEVEL * RIVER_FIGHT_LEVEL);
		expect(riverLevel({ ...river, mourning: true })).toBe(0);
		expect(riverLevel(CALM_VILLAGE)).toBe(0);
		expect(riverLevel({ ...CALM_VILLAGE, area: 'forest' })).toBe(0);
	});

	function setup() {
		const ac = new FakeAudioContext();
		const bed = new RiverBed(ac.asContext(), new Mixer(ac.asContext(), DEFAULT_SETTINGS, { hall: false }), { noise: () => 0.5 });
		const run = (from: number, to: number) => {
			for (let t = from; t <= to; t += 1 / 60) {
				ac.currentTime = t;
				bed.update(t);
			}
		};
		return { ac, bed, run };
	}

	it('builds nothing until the heir reaches the river', () => {
		const { ac, bed, run } = setup();
		run(0, 2);
		expect(bed.running).toBe(false);
		expect(ac.sources).toHaveLength(0);
		bed.setState(river, 2);
		expect(bed.running).toBe(true);
		expect(ac.sources.filter((s) => s.kind === 'buffer' && s.started !== null)).toHaveLength(2);
	});

	it('bubbles now and then, never on a beat', () => {
		const { bed, run } = setup();
		bed.setState(river, 0);
		run(0, 10);
		expect(bed.bubbles).toBeGreaterThan(20);
		expect(bed.bubbles).toBeLessThan(80);
	});

	it('fades out on leaving, then stops its sources', () => {
		const { ac, bed, run } = setup();
		bed.setState(river, 0);
		run(0, 2);
		const sources = ac.sources.filter((s) => s.kind === 'buffer');
		bed.setState({ ...river, area: 'forest' }, 2);
		run(2, 4);
		expect(bed.running).toBe(true);
		const bubbles = bed.bubbles;
		run(4, 8);
		expect(bed.running).toBe(false);
		expect(bed.bubbles).toBe(bubbles);
		expect(sources.every((s) => s.stopped !== null)).toBe(true);
	});
});
