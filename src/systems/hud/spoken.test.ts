import { describe, expect, it } from 'vitest';
import { holdSeconds, SpokenLines } from './spoken';

const FRAME = 1 / 60;
const LESSON = 'Press Space, then J as you dash, to knock its boat off.';

/** The lines as the live region gets them, each with when it was written. */
function region() {
	const said: { text: string; at: number }[] = [];
	let time = 0;
	const lines = new SpokenLines((text) => text && said.push({ text, at: time }));
	const run = (seconds: number) => {
		for (const end = time + seconds; time < end; time += FRAME) lines.update(FRAME);
	};
	return { lines, run, said, texts: () => said.map((s) => s.text) };
}

describe('SpokenLines', () => {
	it('says a lone line within two frames', () => {
		const { lines, run, texts } = region();
		lines.say('Healed.');
		run(FRAME * 1.5);
		expect(texts()).toEqual(['Healed.']);
	});

	it('says every line announced in the same frame', () => {
		const { lines, run, texts } = region();
		lines.say('New heir.');
		lines.say('12 coins banked.');
		run(4);
		expect(texts()).toEqual(['New heir.', '12 coins banked.']);
	});

	it('empties the region before each line, so the same one twice is read twice', () => {
		const written: string[] = [];
		const lines = new SpokenLines((text) => written.push(text));
		lines.say('Not enough coins.');
		lines.say('Not enough coins.');
		for (let i = 0; i < 180; i++) lines.update(FRAME);
		expect(written).toEqual(['', 'Not enough coins.', '', 'Not enough coins.']);
	});

	it('holds a lesson for as long as it takes to read, whatever hits land meanwhile', () => {
		const { lines, run, said } = region();
		lines.say(LESSON, 'lesson');
		run(0.2);
		lines.say('Hit. 2 of 3 hearts.', 'health');
		run(6);
		expect(said.map((s) => s.text)).toEqual([LESSON, 'Hit. 2 of 3 hearts.']);
		expect(said[1]!.at - said[0]!.at).toBeGreaterThan(3.5);
	});

	it('puts a lesson ahead of what was already waiting', () => {
		const { lines, run, texts } = region();
		lines.say('Someone has left flowers.');
		run(0.1);
		lines.say('12 coins banked.');
		lines.say('Hit. 2 of 3 hearts.', 'health');
		lines.say(LESSON, 'lesson');
		run(8);
		expect(texts().slice(0, 3)).toEqual(['Someone has left flowers.', LESSON, 'Hit. 2 of 3 hearts.']);
	});

	it('keeps only the newest hearts, so a long fight never falls behind', () => {
		let hearts = 40;
		const behind: number[] = [];
		const lines = new SpokenLines((text) => text && behind.push(Number(/\d+/.exec(text)![0]) - hearts));
		// A hit every quarter of a second, for ten seconds.
		for (let frame = 0; frame < 600; frame++) {
			if (frame % 15 === 0) lines.say(`Hit. ${--hearts} hearts.`, 'health');
			lines.update(FRAME);
		}
		expect(behind.length).toBeGreaterThan(8);
		// One newer hit at most can land in the frame between emptying the region and filling it.
		expect(Math.max(...behind)).toBeLessThanOrEqual(1);
	});

	it('still says the hearts after a story line and a lesson have both had their time', () => {
		const { lines, run, texts } = region();
		lines.say('Once upon a time, Aldric set out to find the founder\'s treasure.');
		run(0.1);
		lines.say(LESSON, 'lesson');
		lines.say('Hit. 2 of 3 hearts.', 'health');
		run(10);
		expect(texts().slice(1)).toEqual([LESSON, 'Hit. 2 of 3 hearts.']);
	});

	it('drops an old line that never got its turn, but not a lesson', () => {
		const { lines, run, texts } = region();
		lines.say(LESSON.repeat(3), 'lesson');
		lines.say('12 coins banked.');
		lines.say(LESSON, 'lesson');
		run(20);
		expect(texts()).toEqual([LESSON.repeat(3), LESSON]);
	});

	it('stops teaching what the heir has just done', () => {
		const { lines, run, said } = region();
		lines.say(LESSON, 'lesson');
		run(0.5);
		lines.learned();
		lines.say('Its boat is off. Strike now.', 'lesson');
		run(0.1);
		expect(said.map((s) => s.text)).toEqual([LESSON, 'Its boat is off. Strike now.']);
	});

	it('says a fall at once and forgets the rest', () => {
		const { lines, run, texts } = region();
		lines.say(LESSON, 'lesson');
		lines.say('Hit. 0 of 3 hearts.', 'health');
		run(0.2);
		lines.now('Aldric has fallen.');
		run(5);
		expect(texts()).toEqual([LESSON, 'Aldric has fallen.']);
	});

	it('gives a long note no more than a second to itself', () => {
		expect(holdSeconds('x'.repeat(400), 'line')).toBe(1);
		expect(holdSeconds('Healed.', 'line')).toBe(1);
	});
});
