/** Where the pause menu stands when the page hides. */
export interface HideState {
	/** Paused: the menu is open, or it has closed and the closing press is still held. */
	paused: boolean;
	/** The menu has closed but play has not resumed yet. */
	resuming: boolean;
	/** The newer-save notice is up (#406): nothing resumes after it. */
	stale: boolean;
}

/**
 * What hiding the page does (#422): `open` the pause menu from play, as a pause press would;
 * `reopen` it when it had closed but play had not resumed; `none` when a menu or the notice already
 * holds the game.
 */
export function onHide({ paused, resuming, stale }: HideState): 'open' | 'reopen' | 'none' {
	if (stale) return 'none';
	if (!paused) return 'open';
	return resuming ? 'reopen' : 'none';
}

type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

/** Calls `hidden` each time the page hides, never when it shows. Returns the cleanup. */
export function watchHidden(page: Page, hidden: () => void): () => void {
	const onVisibility = () => {
		if (page.visibilityState === 'hidden') hidden();
	};
	page.addEventListener('visibilitychange', onVisibility);
	return () => page.removeEventListener('visibilitychange', onVisibility);
}
