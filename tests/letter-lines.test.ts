import { expect, it } from 'vitest';
import { SHORT_STRINGS } from '../src/systems/generation/notes-short';
import { lintLines } from '../src/systems/story/content/lint';

it('the short letter keeps to the style guide (#634)', () => {
	expect(lintLines(SHORT_STRINGS)).toEqual([]);
});
