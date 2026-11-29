import { bootDevice } from '@core/input/input';

type Matches = (query: string) => boolean;

/**
 * A phone or tablet held upright (#428): a finger is the only pointer, as core's boot rule has it, and
 * the page is taller than wide. A desktop window dragged tall and narrow has a mouse, so it never counts,
 * nor does a laptop with a touch screen. The viewport's own orientation is read, not `screen.orientation`:
 * it is what leaves the camera a strip of the room, and it changes with every turn in every browser.
 */
export function heldUpright(matches: Matches): boolean {
	return bootDevice(matches) === 'touch' && matches('(orientation: portrait)');
}

/** Where things stand when the device is turned back on its side. */
export interface LevelState {
	/** The card paused the game itself: no menu and no notice held it when the device was turned upright. */
	holds: boolean;
	/** The newer-save notice came up behind the card (#406): nothing resumes after it. */
	stale: boolean;
	/** The page hid while the card held the game (#422). */
	hid: boolean;
}

/**
 * What turning back does: `resume` play where it was; `menu` when the page hid meanwhile, so the player
 * still comes back to the pause menu, which takes the card's pause over; `none` when a menu or the notice
 * holds the game under the card.
 */
export function onLevel({ holds, stale, hid }: LevelState): 'resume' | 'menu' | 'none' {
	if (!holds || stale) return 'none';
	return hid ? 'menu' : 'resume';
}

type Media = Pick<Window, 'matchMedia' | 'addEventListener' | 'removeEventListener'>;

/** Calls `turned` each time the device goes upright or back, with which. Returns the cleanup. */
export function watchUpright(win: Media, turned: (upright: boolean) => void): () => void {
	const matches: Matches = (query) => win.matchMedia(query).matches;
	let was = heldUpright(matches);
	const check = () => {
		const now = heldUpright(matches);
		if (now === was) return;
		was = now;
		turned(now);
	};
	// The query's own change event, and resize for a browser that sends none; a pointer plugged in or pulled out has no event of its own to wait for.
	const lists = ['(orientation: portrait)', '(pointer: coarse)', '(any-pointer: fine)', '(any-hover: hover)'].map((query) => win.matchMedia(query));
	for (const list of lists) list.addEventListener?.('change', check);
	win.addEventListener('resize', check);
	return () => {
		for (const list of lists) list.removeEventListener?.('change', check);
		win.removeEventListener('resize', check);
	};
}
