import { Vector2 } from 'three';

/**
 * One wind for everything that moves in it: grass, water, and any mist or
 * leaves drawn with `WIND_GLSL`. Shared uniform objects, like `RIM`, so a
 * material binds them once with `Object.assign(shader.uniforms, WIND)`.
 */
export const WIND = {
	/** Seconds of wind so far. Only world/ advances it, once a frame. */
	windTime: { value: 0 },
	/** Unit x and z the gusts travel along. */
	windDir: { value: new Vector2(0.83, 0.56) },
	/** 0 (still, for reduced motion) to 1. */
	windStrength: { value: 1 },
};

/** Seconds before the clock wraps, so a long session keeps its precision on a phone's 32-bit floats. */
const WRAP = 3600;

export function advanceWind(dt: number): void {
	WIND.windTime.value = (WIND.windTime.value + dt) % WRAP;
}

/** `windGust(xz)`: about 0 to 1, long crests rolling along `windDir` at some 3 m/s, ragged across it. */
export const WIND_GLSL = /* glsl */ `
uniform float windTime;
uniform vec2 windDir;
uniform float windStrength;
float windGust(vec2 xz) {
	float along = dot(xz, windDir);
	float across = dot(xz, vec2(-windDir.y, windDir.x));
	float ragged = sin(across * 0.55 + windTime * 0.21) * 1.7 + sin(across * 1.3 - windTime * 0.13) * 0.6;
	float a = sin((along + ragged) * 0.62 - windTime * 1.9);
	float b = sin((along - ragged * 0.6) * 0.31 - windTime * 0.93 + 1.7);
	return smoothstep(-0.25, 1.5, a + b * 0.75);
}
`;
