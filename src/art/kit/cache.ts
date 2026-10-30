import type { Material, Object3D } from 'three';

/**
 * Built pieces kept by their arguments, so a room re-entered (the village, a
 * dozen times a run) clones meshes instead of rebuilding them. Clones share
 * geometry and material; geometry is marked `userData.shared`, so callers
 * must not dispose it (see `isShared`). Bounded by the number of distinct
 * pieces across the rooms visited, a few MB for the whole slice.
 */
const CACHE = new Map<string, Object3D>();

const keyOf = (name: string, args: unknown[]): string =>
	`${name}:${JSON.stringify(args, (_k, v: unknown) => (v && typeof v === 'object' && 'isMaterial' in v ? `material:${(v as Material).uuid}` : v))}`;

/** Wrap a piece builder so equal arguments return a clone of one built piece. */
export function cached<A extends unknown[], R extends Object3D>(name: string, build: (...args: A) => R): (...args: A) => R {
	return (...args: A): R => {
		const key = keyOf(name, args);
		let piece = CACHE.get(key) as R | undefined;
		if (!piece) {
			piece = build(...args);
			piece.traverse((o) => {
				const g = (o as { geometry?: { userData: Record<string, unknown> } }).geometry;
				if (g) g.userData.shared = true;
			});
			CACHE.set(key, piece);
		}
		return piece.clone() as R;
	};
}

/** True for geometry owned by the kit cache (or a shared shape): never dispose it. */
export function isShared(geometry: { userData: Record<string, unknown> }): boolean {
	return geometry.userData.shared === true;
}

/** Number of cached pieces, for tests and captures. */
export function cachedPieces(): number {
	return CACHE.size;
}
