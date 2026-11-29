import { describe, expect, it } from 'vitest';
import { onHide, watchHidden } from './hide';

describe('onHide', () => {
	it('opens the menu from play', () => {
		expect(onHide({ paused: false, resuming: false, stale: false })).toBe('open');
	});

	it('leaves an open menu alone', () => {
		expect(onHide({ paused: true, resuming: false, stale: false })).toBe('none');
	});

	it('reopens a menu that closed with its closing press still held', () => {
		expect(onHide({ paused: true, resuming: true, stale: false })).toBe('reopen');
	});

	it('never opens the menu over the newer-save notice', () => {
		expect(onHide({ paused: true, resuming: false, stale: true })).toBe('none');
		expect(onHide({ paused: true, resuming: true, stale: true })).toBe('none');
		expect(onHide({ paused: false, resuming: false, stale: true })).toBe('none');
	});
});

describe('watchHidden', () => {
	function page() {
		return Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
	}

	it('calls back when the page hides, and not when it shows', () => {
		const doc = page();
		let hides = 0;
		watchHidden(doc, () => hides++);

		doc.visibilityState = 'hidden';
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(hides).toBe(1);

		doc.visibilityState = 'visible';
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(hides).toBe(1);

		doc.visibilityState = 'hidden';
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(hides).toBe(2);
	});

	it('ignores a visibilitychange sent while the page still shows', () => {
		// two-tabs.spec.ts sends one as a tab closes, without hiding the page.
		const doc = page();
		let hides = 0;
		watchHidden(doc, () => hides++);
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(hides).toBe(0);
	});

	it('stops listening once cleaned up', () => {
		const doc = page();
		let hides = 0;
		const stop = watchHidden(doc, () => hides++);
		stop();
		doc.visibilityState = 'hidden';
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(hides).toBe(0);
	});
});
