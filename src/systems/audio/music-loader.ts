/** Loads in all, the first included, before the session goes on without music. */
export const MUSIC_LOAD_TRIES = 3;

export interface MusicLoaderHooks<M> {
	/** The import itself: `() => import('./music')`. */
	load: () => Promise<M>;
	/** The system has been disposed: a load that settles after this is dropped either way. */
	disposed: () => boolean;
	loaded: (module: M) => void;
	/** A load failed while the game ran. `final` once there is no try left. */
	failed: (err: unknown, attempt: number, final: boolean) => void;
}

/**
 * The music's code, loaded on the first gesture so it stays out of the first-load chunk. A load that fails
 * (a dropped connection, a chunk gone after a deploy) is tried again on `retry()`, which audio/ calls on each
 * room change, up to `MUSIC_LOAD_TRIES` loads in all (#473).
 */
export class MusicLoader<M> {
	attempts = 0;
	private loading = false;
	private done = false;

	constructor(private readonly hooks: MusicLoaderHooks<M>) {}

	/** Loaded, or given up on: nothing more to try. */
	get settled(): boolean {
		return this.done;
	}

	start(): void {
		if (this.done || this.loading || this.attempts >= MUSIC_LOAD_TRIES) return;
		this.attempts++;
		this.loading = true;
		const attempt = this.attempts;
		this.hooks
			.load()
			.then((module) => {
				this.loading = false;
				if (this.hooks.disposed()) return;
				this.done = true;
				this.hooks.loaded(module);
			})
			// After dispose the failure is nothing to report: in unit tests the environment is torn down under a
			// slow import (#473). Before it, the game goes on without music rather than with an unhandled rejection.
			.catch((err: unknown) => {
				this.loading = false;
				if (this.hooks.disposed()) return;
				const final = attempt >= MUSIC_LOAD_TRIES;
				if (final) this.done = true;
				this.hooks.failed(err, attempt, final);
			});
	}

	/** Another try, if a load has failed and tries are left. Nothing before the first load or after success. */
	retry(): void {
		if (this.attempts > 0) this.start();
	}
}
