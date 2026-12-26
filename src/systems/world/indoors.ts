import type { RoomId } from '@core/types';

/** Rooms under a roof: flagstones, torches at the doors, and no sky, leaf light or treetops past the walls. */
export const INDOOR_ROOMS: ReadonlySet<RoomId> = new Set<RoomId>(['cellar', 'chapel']);
