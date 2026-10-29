/**
 * Plain, JSON-serialisable value types shared by events, saves and telemetry.
 * Keep THREE types out of events so payloads can be logged and exported as-is.
 */

export interface Vec2 {
	x: number;
	z: number;
}

export interface Vec3 {
	x: number;
	y: number;
	z: number;
}

/** Stable id of a room definition, e.g. `village`, `pot-corridor`. */
export type RoomId = string;

/** Id of one authored state of a room, e.g. `base`, `collapsed`, `flooded`. */
export type RoomStateId = string;

/** Which side of combat an entity is on. Neutral things (pots) are hit by the player only. */
export type Team = 'player' | 'enemy' | 'neutral';

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
