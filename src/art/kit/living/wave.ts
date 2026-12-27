import { Vector4 } from 'three';

/** The ring running out through the grass: centre x and z, how far out its front is (m), and strength (0 = none). Shared, like `WIND`. */
export const WAVE = { grassWave: { value: new Vector4() } };

/**
 * Lean the grass away from `centre` as a front `radius` metres out passes: call it every frame with a growing radius.
 * `strength` runs from 0 (off) to 1. One wave at a time; entering a room ends it, and reduced motion holds the grass still.
 */
export function waveGrass(centre: { x: number; z: number }, radius: number, strength: number): void {
	WAVE.grassWave.value.set(centre.x, centre.z, radius, Math.min(1, Math.max(0, strength)));
}

/** `waveLean(xz)`: which way a blade standing there leans, and how far, 0 to 1. Steep ahead of the front, slow to stand up again behind it. */
export const WAVE_GLSL = /* glsl */ `
uniform vec4 grassWave;
vec2 waveLean(vec2 xz) {
	vec2 away = xz - grassWave.xy;
	float reach = length(away);
	float past = grassWave.z - reach;
	float d = past / (past > 0.0 ? 1.5 : 0.5);
	return away / max(reach, 0.1) * grassWave.w * exp(-d * d);
}
`;
