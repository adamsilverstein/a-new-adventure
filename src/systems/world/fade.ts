/** Real seconds the black fade takes to clear after a room transition. */
const FADE_SECONDS = 0.22;
/** The most one frame may clear, so the freeze while a room builds doesn't use the fade up before it is seen. */
const MAX_STEP_SECONDS = 1 / 30;

/** The fade's opacity after a frame of `realDt` seconds. */
export function clearFade(fade: number, realDt: number): number {
	return Math.max(0, fade - Math.min(realDt, MAX_STEP_SECONDS) / FADE_SECONDS);
}
