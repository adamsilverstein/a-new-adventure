import type { KingdomSave } from '@core/kingdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { deedsLine, eraseLine, hasStory, procession, titleKey } from './model';
import { registerTitleStrings } from './strings';

type Family = Parameters<typeof procession>[0];

const room = (visited: boolean) => ({ stateId: 'base', changedInGeneration: 0, visited, cleared: [], scuffs: [] }) as unknown as KingdomSave['rooms'][string];

function family(generation: number, more: Partial<Family> = {}): Family {
	return {
		seed: 7,
		generation,
		heir: { name: 'Osric', generation } as KingdomSave['heir'],
		history: Array.from({ length: generation - 1 }, (_, i) => ({ generation: i + 1, heirName: `Heir ${i + 1}` })) as unknown as KingdomSave['history'],
		rooms: {},
		bank: 0,
		seals: {},
		...more,
	};
}

const press = (key: string, more: Partial<KeyboardEvent> = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, repeat: false, ...more });
const FREE = { button: false, asking: false };
const ON_BUTTON = { button: true, asking: false };

beforeAll(registerTitleStrings);

describe('title model', () => {
	it('knows a new player from a returning one', () => {
		expect(hasStory(family(1))).toBe(false);
		expect(hasStory(family(1, { rooms: { village: room(false) } }))).toBe(false);
		expect(hasStory(family(1, { rooms: { village: room(true) } }))).toBe(true);
		expect(hasStory(family(2))).toBe(true);
	});

	it('walks the living heir first, then the ones before, newest first, up to the limit', () => {
		expect(procession(family(1), 6)).toHaveLength(1);
		expect(procession(family(9), 6)).toHaveLength(6);
		const look = procession(family(2), 6)[1]!;
		const kept = { ...look, height: 0.5 };
		const save = family(3);
		save.history[1]!.look = kept;
		expect(procession(save, 6)[1]).toBe(kept);
	});

	it('says what the family has done, and nothing for nothing', () => {
		expect(deedsLine(family(2))).toBe('');
		expect(deedsLine(family(2, { bank: 1 }))).toBe('1 coin banked');
		expect(deedsLine(family(2, { bank: 64, seals: { a: { broken: true }, b: { broken: false } } as unknown as KingdomSave['seals'] }))).toBe('64 coins banked, 1 seal broken');
	});

	it('names who would be lost', () => {
		expect(eraseLine(family(1))).toContain("Osric's story");
		expect(eraseLine(family(4))).toContain('all 4 generations');
	});
});

describe('titleKey', () => {
	it('starts on any ordinary key', () => {
		for (const key of ['a', 'x', 'Enter', ' ', '5']) expect(titleKey(press(key), FREE)).toBe('start');
	});

	it('leaves Enter and Space to the button they are on', () => {
		for (const key of ['Enter', ' ']) expect(titleKey(press(key), ON_BUTTON)).toBeNull();
		expect(titleKey(press('x'), ON_BUTTON)).toBe('start');
	});

	it('moves on the arrows and backs out on Escape', () => {
		expect(titleKey(press('ArrowRight'), ON_BUTTON)).toBe('next');
		expect(titleKey(press('ArrowUp'), ON_BUTTON)).toBe('previous');
		expect(titleKey(press('Escape'), ON_BUTTON)).toBe('back');
	});

	it('leaves Tab, modifiers, shortcuts, function keys and held keys alone', () => {
		for (const key of ['Tab', 'Shift', 'F5', 'AudioVolumeUp']) expect(titleKey(press(key), FREE)).toBeNull();
		expect(titleKey(press('r', { metaKey: true }), FREE)).toBeNull();
		expect(titleKey(press('x', { repeat: true }), FREE)).toBeNull();
	});

	it('never starts under the New kingdom question', () => {
		expect(titleKey(press('x'), { button: true, asking: true })).toBeNull();
		expect(titleKey(press('Escape'), { button: true, asking: true })).toBe('back');
	});
});
