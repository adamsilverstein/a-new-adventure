import { type Camera, Vector3 } from 'three';

/** What of the HUD may hide something in the room: the corners, the bars and the touch controls. */
const HUD = '.hud-hearts, .hud-coins, .hud-tr, .hud-guardian, .hud-teach, .minimap, .touch-menu-button, .touch-rest, .touch-button';
/** The lines at the foot of the screen, which come and go. */
export const LINES = '.hud-bark[data-anchor="caption"]';

const at = new Vector3();

/** Whether a point is in the picture and clear of the HUD, with `room` pixels round it. */
export type InTheClear = (x: number, y: number, z: number, room: number) => boolean;

/** Where on someone's body to look for the HUD, metres up, and the pixels each needs round it: about half their width on a phone. */
const BODY = [0.1, 0.9, 1.7];
const BODY_ROOM = 12;

/** Whether someone standing at a spot would be in the clear from feet to head. */
export const bodyClear = (clear: InTheClear, x: number, z: number): boolean => BODY.every((y) => clear(x, y, z, BODY_ROOM));

/** Reads the picture and the HUD, or `what` else is over it, once, for asking about many points in the same frame. */
export function clearNow(camera: Camera, overlay: HTMLElement, what = HUD): InTheClear {
	const frame = overlay.getBoundingClientRect();
	if (!frame.width || !frame.height) return () => true;
	camera.updateMatrixWorld();
	const boxes = [...overlay.querySelectorAll(what)].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
	return (x, y, z, room) => {
		at.set(x, y, z).project(camera);
		const px = frame.left + ((at.x + 1) / 2) * frame.width;
		const py = frame.top + ((1 - at.y) / 2) * frame.height;
		const within = (b: DOMRect, by: number) => px > b.left - by && px < b.right + by && py > b.top - by && py < b.bottom + by;
		return at.z <= 1 && within(frame, -room) && !boxes.some((b) => within(b, room));
	};
}
