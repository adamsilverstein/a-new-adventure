import { describe, expect, it } from 'vitest';
import { kindOf, lintLines } from '../src/systems/story/content/lint';
import { allStrings, collect, readStrings, render, sample, seedOf, type Manifest } from '../scripts/review-sheet';

const strings = allStrings();

describe('review sheet', () => {
	it('reads string tables from every system', () => {
		expect(strings['tell.flooded']).toBe('Water under the door');
		expect(strings['note.change.well-yard.flooded']).toBeTruthy();
		expect(strings['item.lodestone']).toBe('Lodestone');
		expect(strings['story.widow.hello']).toBeTruthy();
	});

	it('holds every note, item, tell and name in the game to the style guide', () => {
		const linted = new Set(['note', 'item-name', 'item-find', 'item-tree', 'tell', 'name']);
		const lines = Object.fromEntries(Object.entries(strings).filter(([k]) => linted.has(kindOf(k))));
		expect(Object.keys(lines).length).toBeGreaterThan(100);
		expect(lintLines(lines)).toEqual([]);
	});

	it('reads every line key in the game', () => {
		expect(readStrings().unparsed).toEqual([]);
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
		const m: Manifest = { batch: 'test', rooms: ['forest-edge', 'well-yard'], characters: ['widow'], items: ['lodestone'], unsure: ['story.widow.slain', 'story.widow.nope'] };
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
		expect(sheet).toContain('[the style guide](../STYLE-GUIDE.md)');
		expect(sheet).toMatch(/`story\.child\.flood` \| .* \| npc child, room:well-yard flooded \|/);
		expect(data.sampled.size).toBe(Math.ceil((data.lineCount - 1) / 3));
		// M2 items have no family-tree line yet; M3a's must (W1-09).
		// And an unsure key that isn't on the sheet is reported, not dropped.
		expect(data.missing).toEqual(['item.lodestone.tree', 'story.widow.nope (marked unsure, not on the sheet)']);
	});

	it('lists screen templates in their own section, without the key-kind check', () => {
		const m: Manifest = { batch: 'x', items: ['bridge-iron'], screen: ['family.found'] };
		const data = collect(m, strings);
		const sheet = render(m, strings, data);
		expect(sheet).toContain('## Screen text');
		expect(sheet).not.toContain('### Screen text');
		expect(sheet).toMatch(/`family\.found` \| Found the \{item\} \|/);
		expect(data.problems).toEqual([]);
		// Listed under keys instead, the same template is still flagged.
		expect(collect({ batch: 'x', keys: ['family.found'] }, strings).problems.map((p) => `${p.key} ${p.rule}`)).toEqual(['family.found kind']);
	});

	it('shows a line\'s context in the Fires on column, and reports context for a line not on the sheet', () => {
		const m: Manifest = { batch: 'x', screen: ['door.barred.ford'], context: { 'door.barred.ford': 'old-ford south door, in base or flooded', 'door.sealed': 'nowhere' } };
		const data = collect(m, strings);
		const sheet = render(m, strings, data);
		expect(sheet).toMatch(/`door\.barred\.ford` \| Barred shut\. The ford runs too deep to cross\. \| \d+ \| old-ford south door, in base or flooded \|/);
		expect(data.missing).toEqual(['door.sealed (has context, not on the sheet)']);
		// A storylet's own "Fires on" text comes first.
		const both = collect({ batch: 'x', keys: ['story.child.flood'], context: { 'story.child.flood': 'by the well' } }, strings);
		expect(both.fires['story.child.flood']).toBe('npc child, room:well-yard flooded; by the well');
	});

	it('reports what a sheet would otherwise drop', () => {
		const data = collect({ batch: 'x', rooms: ['forest-edge'], characters: ['nobody'], keys: ['hud.death.relic'] }, strings, { unparsed: ['note.change.forest-edge.overgrown.died', 'note.change.weir.flooded'] });
		expect(data.missing).toContain('story.nobody.*');
		expect(data.problems.map((p) => `${p.key} ${p.rule}`)).toEqual(['note.change.forest-edge.overgrown.died unparsed', 'hud.death.relic kind']);
		const noNotes = collect({ batch: 'x', rooms: ['forest-edge'] }, Object.fromEntries(Object.entries(strings).filter(([k]) => !k.startsWith('note.change.forest-edge.scorched'))));
		expect(noNotes.missing).toEqual(['note.change.forest-edge.scorched']);
	});

	it('links the guide from wherever the sheet is written, and bolds a bark over 15 words', () => {
		const m: Manifest = { batch: 'x', characters: ['elder'] };
		const sheet = render(m, strings, collect(m, strings), () => true, '../..');
		expect(sheet).toContain('[the style guide](../../STYLE-GUIDE.md)');
		expect(sheet).toContain('[the director log](../../director-log.md)');
		expect(sheet).toMatch(/`story\.elder\.hello-2` \| [^|]+ \| \*\*19\*\* \|/);
	});

	it('lints every line on the sheet', () => {
		const bad = { ...strings, 'story.widow.slain': 'They killed the Old Stag!' };
		const data = collect({ batch: 'x', characters: ['widow'] }, bad);
		expect(data.problems.map((p) => p.rule).sort()).toEqual(['avoid', 'exclaim']);
		expect(render({ batch: 'x' }, bad, data)).toContain('`story.widow.slain` exclaim');
	});
});
