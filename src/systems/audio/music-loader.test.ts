import { describe, expect, it, vi } from 'vitest';
import { MUSIC_LOAD_TRIES, MusicLoader } from './music-loader';

const settle = () => new Promise((done) => setTimeout(done, 0));

function loader(results: ('ok' | 'fail')[], disposed = () => false) {
	let i = 0;
	const loaded = vi.fn();
	const failed = vi.fn();
	const l = new MusicLoader<string>({
		load: () => (results[i++] === 'ok' ? Promise.resolve('music') : Promise.reject(new Error('gone'))),
		disposed,
		loaded,
		failed,
	});
	return { l, loaded, failed, calls: () => i };
}

describe('MusicLoader (#485)', () => {
	it('loads once and is done', async () => {
		const t = loader(['ok']);
		t.l.start();
		t.l.start();
		await settle();
		expect(t.loaded).toHaveBeenCalledWith('music');
		expect(t.l.settled).toBe(true);
		t.l.retry();
		expect(t.calls()).toBe(1);
	});

	it('retries only after a failure, never two loads at once, and gives up at the cap', async () => {
		const t = loader(['fail', 'fail', 'fail', 'ok']);
		t.l.retry();
		expect(t.calls()).toBe(0);
		t.l.start();
		t.l.retry();
		expect(t.calls()).toBe(1);
		await settle();
		for (let i = 0; i < 5; i++) {
			t.l.retry();
			await settle();
		}
		expect(t.calls()).toBe(MUSIC_LOAD_TRIES);
		expect(t.failed.mock.calls.map(([, attempt, final]) => [attempt, final])).toEqual([
			[1, false],
			[2, false],
			[3, true],
		]);
		expect(t.loaded).not.toHaveBeenCalled();
		expect(t.l.settled).toBe(true);
	});

	it('drops whatever settles after dispose', async () => {
		let gone = false;
		const t = loader(['fail'], () => gone);
		t.l.start();
		gone = true;
		await settle();
		expect(t.failed).not.toHaveBeenCalled();
		const ok = loader(['ok'], () => true);
		ok.l.start();
		await settle();
		expect(ok.loaded).not.toHaveBeenCalled();
	});

	it('reports a player that fails to build once its code loaded as final, with no retry', async () => {
		let i = 0;
		const failed = vi.fn();
		const l = new MusicLoader<string>({
			load: () => {
				i++;
				return Promise.resolve('music');
			},
			disposed: () => false,
			loaded: () => {
				throw new Error('no context');
			},
			failed,
		});
		l.start();
		await settle();
		expect(failed).toHaveBeenCalledTimes(1);
		expect(failed.mock.calls[0]!.slice(1)).toEqual([1, true]);
		expect((failed.mock.calls[0]![0] as Error).message).toBe('no context');
		expect(l.settled).toBe(true);
		l.retry();
		await settle();
		expect(i).toBe(1);
		expect(failed).toHaveBeenCalledTimes(1);
	});
});
