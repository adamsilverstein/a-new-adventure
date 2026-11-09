import { describe, expect, it } from 'vitest';
import { allStrings, collect, render, sample, seedOf, type Manifest } from '../scripts/review-sheet';

const strings = allStrings();

describe('review sheet', () => {
	it('reads string tables from every system', () => {
		expect(strings['tell.flooded']).toBe('Water under the door');
		expect(strings['note.change.well-yard.flooded']).toBeTruthy();
		expect(strings['item.lodestone']).toBe('Lodestone');
		expect(strings['story.widow.hello']).toBeTruthy();
	});

	it('samples the same third of the lines for the same batch, whatever the order', () => {
		const keys = Array.from({ length: 30 }, (_, i) => `story.elder.l${i}`);
		const a = sample(keys, seedOf('A1'));
		expect(a.size).toBe(10);
		expect(sample([...keys].reverse(), seedOf('A1'))).toEqual(a);
		expect(sample(keys, seedOf('A2'))).not.toEqual(a);
		expect(sample(['item.x', 'item.x.desc', 'item.x.tree'], 1)).not.toContain('item.x');
	});

	it('lists each room-state with its tell, prize, notes and story lines, and ends with a Minutes line', () => {
		const m: Manifest = { batch: 'test', rooms: ['forest-edge', 'well-yard'], characters: ['widow'], items: ['lodestone'], unsure: ['story.widow.slain'] };
		const data = collect(m, strings);
		const sheet = render(m, strings, data);
		expect(sheet).toContain('### Forest edge (`forest-edge`): scorched');
		expect(sheet).toContain('![Forest edge (`forest-edge`): scorched](test/forest-edge-scorched.png)');
		expect(sheet).toMatch(/\*\*Prize:\*\* chest `prize-charcoal-cache`, 12 coins/);
		expect(sheet).toContain('`note.change.forest-edge.scorched.fought`');
		expect(sheet).toContain('`story.place.flooded`');
		expect(sheet).toContain('`story.child.flood`');
		expect(sheet).toMatch(/\| \*\*read\*\* \| `item\.lodestone` \|/);
		expect(sheet).toMatch(/\*\*unsure\*\* \| `story\.widow\.slain`/);
		expect(sheet).toMatch(/\*\*Minutes:\*\* ___/);
		expect(data.sampled.size).toBe(Math.ceil((data.lineCount - 1) / 3));
		// M2 items have no family-tree line yet; M3a's must (W1-09).
		expect(data.missing).toEqual(['item.lodestone.tree']);
	});

	it('lints every line on the sheet', () => {
		const bad = { ...strings, 'story.widow.slain': 'They killed the Old Stag!' };
		const data = collect({ batch: 'x', characters: ['widow'] }, bad);
		expect(data.problems.map((p) => p.rule).sort()).toEqual(['avoid', 'exclaim']);
		expect(render({ batch: 'x' }, bad, data)).toContain('`story.widow.slain` exclaim');
	});
});
