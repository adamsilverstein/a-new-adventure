/** Work too long for one frame: it stops for breath at each `yield`. */
export type Steps<T> = Generator<undefined, T>;

/** The same work, all at once. */
export function atOnce<T>(steps: Steps<T>): T {
	for (;;) {
		const { done, value } = steps.next();
		if (done) return value;
	}
}
