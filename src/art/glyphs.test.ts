import { describe, expect, it } from 'vitest';
import { controlGlyph, controlSvg, spellGlyph, type TouchControl } from './glyphs';

const CONTROLS: readonly TouchControl[] = ['move', 'attack', 'dash', 'cast', 'interact', 'map', 'pause'];

describe('control glyphs (#426)', () => {
	it('has a shape of its own for every on-screen control', () => {
		const shapes = CONTROLS.map((control) => controlGlyph(control));
		for (const shape of shapes) expect(shape).toMatch(/^<(path|circle) /);
		expect(new Set(shapes).size).toBe(CONTROLS.length);
	});

	it("draws Cast as its spell's glyph, and a spark for a spell with none", () => {
		expect(controlGlyph('cast', 'ember')).toBe(`<path d="${spellGlyph('ember')}"/>`);
		expect(spellGlyph('ember')).not.toBe(spellGlyph(null));
		expect(spellGlyph('no-such-spell')).toBe(spellGlyph(null));
		expect(controlGlyph('cast')).toBe(`<path d="${spellGlyph(null)}"/>`);
	});

	it('styles nothing by class, so the glyph draws the same in any system', () => {
		for (const control of CONTROLS) expect(controlGlyph(control, 'ember')).not.toContain('class=');
	});

	it('wraps a glyph in an svg screen readers skip: the words beside it name the control', () => {
		const svg = controlSvg('attack', 'some-class');
		expect(svg).toContain('class="some-class"');
		expect(svg).toContain('aria-hidden="true"');
		expect(svg).toContain(controlGlyph('attack'));
	});
});
