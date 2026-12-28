import { describe, expect, it } from 'vitest';
import type { GuardianMemory } from '@core/kingdom';
import { ENTRANCE_BEATS, entranceAt, entranceFor, entranceShot } from './entrance';
import { normaliseMemory } from './memory';

const memory = (patch: Partial<GuardianMemory>): GuardianMemory => ({ ...normaliseMemory(undefined), ...patch });
const FORMS = ['old-stag', 'fawn', 'troll'] as const;

describe('which entrance a heir gets (#635)', () => {
	it('keeps the shafts off until the name has nearly gone, and has them back as the shot ends', () => {
		for (const form of ['old-stag', 'fawn', 'troll'] as const) {
			const { end } = ENTRANCE_BEATS[form];
			expect(entranceAt(form, end + 150).set.clear).toBe(1);
			expect(entranceAt(form, end + 300).set.clear).toBeGreaterThan(0.8);
			expect(entranceAt(form, end + 750).set.clear).toBe(0);
		}
	});

	it('is the full one for a family that has never met it, the short one for a later heir, and none twice', () => {
		expect(entranceFor('old-stag', memory({}), 1, false)?.kind).toBe('full');
		expect(entranceFor('old-stag', memory({ met: [1] }), 2, false)?.kind).toBe('short');
		expect(entranceFor('old-stag', memory({ met: [1, 2] }), 2, false)).toBeNull();
	});

	it('gives the fawn its own first meeting, though it shares the slain stag\'s record', () => {
		const deeds = [{ generation: 2, heirName: 'Bram', outcome: 'slain' as const }];
		expect(entranceFor('fawn', memory({ met: [1, 2], deeds }), 3, false)?.kind).toBe('full');
		expect(entranceFor('fawn', memory({ met: [1, 2, 3], deeds }), 4, false)?.kind).toBe('short');
	});

	it('is one still picture under reduced motion: no move, no push and a cut back', () => {
		for (const form of FORMS) {
			const shot = entranceShot(entranceFor(form, memory({}), 1, true)!, { x: 0, z: 0 });
			expect(shot.path).toHaveLength(1);
			expect(shot.pushMs).toBe(0);
		}
	});
});

describe('the shot', () => {
	it.each(FORMS)('%s: is about two and a half seconds, skippable, and never dips under the ground', (form) => {
		const shot = entranceShot(entranceFor(form, memory({}), 1, false)!, { x: 0, z: 5 });
		const moving = shot.pushMs + shot.holdMs;
		expect(moving).toBeGreaterThan(2000);
		expect(moving).toBeLessThan(3000);
		expect(shot.skipAfterMs).toBeLessThan(500);
		for (const k of shot.path!) expect(k.focus.y + k.distance * Math.sin((k.pitchDeg * Math.PI) / 180), `at ${k.atMs}`).toBeGreaterThan(0.6);
	});

	it.each(FORMS)('%s: ends as the plain guardian on its spot, with the stage bare', (form) => {
		const { pose, set } = entranceAt(form, ENTRANCE_BEATS[form].end + 1000);
		expect(pose).toMatchObject({ kneel: 0, flare: 0, outline: true, shade: 0 });
		expect(Math.hypot(pose.offset.x, pose.offset.y, pose.offset.z)).toBeCloseTo(0);
		expect(pose.pitch).toBeCloseTo(0);
		expect(set).toMatchObject({ mist: 0, halo: 0, title: 0, clear: 0 });
	});

	it('has the fawn look into the camera under its name, on the side the camera stands, and at the heir again after it', () => {
		const { title, end } = ENTRANCE_BEATS.fawn;
		const from = entranceShot(entranceFor('fawn', memory({}), 1, false)!, { x: 0, z: 0 }).path!.at(-1)!.yawDeg!;
		for (const ms of [title, end]) expect(entranceAt('fawn', ms).pose.turn * Math.sign(from)).toBeGreaterThan(0.3);
		expect(entranceAt('fawn', 0).pose.turn).toBe(0);
		expect(entranceAt('fawn', end + 1000).pose.turn).toBe(0);
	});

	it('brings the troll out of the water and down on its spot at the strike', () => {
		expect(entranceAt('troll', 0).pose.offset.y).toBeLessThan(-3);
		expect(entranceAt('troll', ENTRANCE_BEATS.troll.strike).pose.offset.y).toBeCloseTo(0);
	});
});
