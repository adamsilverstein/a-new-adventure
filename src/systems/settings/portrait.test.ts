import { describe, expect, it } from 'vitest';
import { heldUpright, onLevel, watchUpright } from './portrait';

const PHONE = ['(pointer: coarse)', '(any-pointer: coarse)'];
const DESKTOP = ['(pointer: fine)', '(any-pointer: fine)', '(hover: hover)', '(any-hover: hover)'];
const PORTRAIT = '(orientation: portrait)';
const media = (...on: string[]) => (query: string) => on.includes(query);

describe('heldUpright', () => {
	it('is a phone or tablet taller than wide', () => {
		expect(heldUpright(media(...PHONE, PORTRAIT))).toBe(true);
	});

	it('is not a phone on its side', () => {
		expect(heldUpright(media(...PHONE))).toBe(false);
	});

	it('is never a desktop, however tall and narrow its window', () => {
		expect(heldUpright(media(...DESKTOP, PORTRAIT))).toBe(false);
	});

	it('is never a laptop with a touch screen, or a tablet with a mouse', () => {
		expect(heldUpright(media(...DESKTOP, '(any-pointer: coarse)', PORTRAIT))).toBe(false);
		expect(heldUpright(media(...PHONE, '(any-pointer: fine)', '(any-hover: hover)', PORTRAIT))).toBe(false);
		expect(heldUpright(media(...PHONE, '(any-hover: hover)', PORTRAIT))).toBe(false);
	});
});

describe('onLevel', () => {
	it('resumes the game the card paused', () => {
		expect(onLevel({ holds: true, stale: false, hid: false })).toBe('resume');
	});

	it('leaves a game the player had paused alone', () => {
		expect(onLevel({ holds: false, stale: false, hid: false })).toBe('none');
		expect(onLevel({ holds: false, stale: false, hid: true })).toBe('none');
	});

	it('opens the menu when the page hid behind the card', () => {
		expect(onLevel({ holds: true, stale: false, hid: true })).toBe('menu');
	});

	it('never resumes past the newer-save notice', () => {
		expect(onLevel({ holds: true, stale: true, hid: false })).toBe('none');
		expect(onLevel({ holds: true, stale: true, hid: true })).toBe('none');
		expect(onLevel({ holds: false, stale: true, hid: false })).toBe('none');
	});
});

describe('watchUpright', () => {
	/** A window whose media queries are whatever `on` holds; `change(query)` flips one and tells its listeners. */
	function win(...start: string[]) {
		const on = new Set(start);
		const lists = new Map<string, EventTarget>();
		const target = new EventTarget();
		return Object.assign(target, {
			matchMedia(query: string) {
				if (!lists.has(query)) lists.set(query, new EventTarget());
				const list = lists.get(query)!;
				return Object.defineProperty(list, 'matches', { configurable: true, get: () => on.has(query) }) as unknown as MediaQueryList;
			},
			set(query: string, matches: boolean) {
				if (matches) on.add(query);
				else on.delete(query);
			},
			change(query: string, matches: boolean) {
				this.set(query, matches);
				lists.get(query)?.dispatchEvent(new Event('change'));
			},
		});
	}

	it('calls back on each turn, with which way', () => {
		const w = win(...PHONE);
		const turns: boolean[] = [];
		watchUpright(w as unknown as Window, (upright) => turns.push(upright));
		expect(turns).toEqual([]);

		w.change(PORTRAIT, true);
		w.change(PORTRAIT, false);
		w.change(PORTRAIT, true);
		expect(turns).toEqual([true, false, true]);
	});

	it('hears a turn from a resize alone, once', () => {
		const w = win(...PHONE);
		const turns: boolean[] = [];
		watchUpright(w as unknown as Window, (upright) => turns.push(upright));

		w.set(PORTRAIT, true);
		w.dispatchEvent(new Event('resize'));
		// The query's own event for the same turn, and a resize that turns nothing.
		w.change(PORTRAIT, true);
		w.dispatchEvent(new Event('resize'));
		expect(turns).toEqual([true]);
	});

	it('says nothing for a desktop window dragged tall', () => {
		const w = win(...DESKTOP);
		const turns: boolean[] = [];
		watchUpright(w as unknown as Window, (upright) => turns.push(upright));
		w.change(PORTRAIT, true);
		w.dispatchEvent(new Event('resize'));
		expect(turns).toEqual([]);
	});

	it('drops the card when a mouse is plugged in', () => {
		const w = win(...PHONE, PORTRAIT);
		const turns: boolean[] = [];
		watchUpright(w as unknown as Window, (upright) => turns.push(upright));
		w.change('(any-pointer: fine)', true);
		expect(turns).toEqual([false]);
	});

	it('works where a query list has no events', () => {
		const w = win(...PHONE);
		const plain = { ...w, matchMedia: (query: string) => ({ matches: w.matchMedia(query).matches }) as MediaQueryList, addEventListener: w.addEventListener.bind(w), removeEventListener: w.removeEventListener.bind(w) };
		const turns: boolean[] = [];
		const stop = watchUpright(plain as unknown as Window, (upright) => turns.push(upright));
		w.set(PORTRAIT, true);
		w.dispatchEvent(new Event('resize'));
		expect(turns).toEqual([true]);
		expect(() => stop()).not.toThrow();
	});

	it('stops listening once cleaned up', () => {
		const w = win(...PHONE);
		const turns: boolean[] = [];
		const stop = watchUpright(w as unknown as Window, (upright) => turns.push(upright));
		stop();
		w.change(PORTRAIT, true);
		w.dispatchEvent(new Event('resize'));
		expect(turns).toEqual([]);
	});
});
