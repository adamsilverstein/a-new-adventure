let query: MediaQueryList | null | undefined;

/** Whether the player asked their system for less motion, read live. False where there is no window (tests). */
export function prefersReducedMotion(): boolean {
	query ??= typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	return query?.matches ?? false;
}
