/** The buttons of the first connected pad, or null without one. */
export function firstPadButtons(): boolean[] | null {
	if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
	for (const pad of navigator.getGamepads()) if (pad?.connected) return pad.buttons.map((b) => b.pressed);
	return null;
}

/**
 * Fresh pad button presses, read once a frame (#418). A pad sends no DOM event, so audio/ polls it itself
 * while the sound waits on a gesture. Buttons only: a stick tilt is no user activation in any browser.
 */
export class PadPresses {
	private held: boolean[] = [];

	constructor(private readonly read: () => readonly boolean[] | null = firstPadButtons) {}

	/** True when a button went down since the last call. */
	fresh(): boolean {
		const now = this.read() ?? [];
		const pressed = now.some((down, i) => down && !this.held[i]);
		this.held = [...now];
		return pressed;
	}
}
