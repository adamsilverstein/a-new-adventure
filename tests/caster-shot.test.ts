import { expect, it } from 'vitest';
import { TUNING } from '../src/systems/enemies/tuning';
import { SURPRISE } from '../src/systems/surprises/rules';

it('holds the runaway back from as far as a caster shoots', () => {
	expect(SURPRISE.shot).toBe(TUNING.caster.aggro);
});
