import {
	Color,
	DataTexture,
	Fog,
	LinearFilter,
	LinearMipmapLinearFilter,
	Material,
	RedFormat,
	RepeatWrapping,
	type Scene,
	ShaderChunk,
	Vector2,
	Vector3,
	Vector4,
	type WebGLProgramParametersWithUniforms,
} from 'three';

/** Most warm lights (torches, campfires, lanterns) one room can show at once. */
export const MAX_GLOWS = 8;

const NOISE_SIZE = 128;

/** Tiling value noise (four octaves), shared by the canopy, the clouds and the mist. */
function noiseTexture(): DataTexture {
	const n = NOISE_SIZE;
	const out = new Float32Array(n * n);
	let seed = 7;
	const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
	let total = 0;
	for (const [cells, weight] of [
		[8, 0.5],
		[16, 0.27],
		[32, 0.15],
		[64, 0.08],
	] as const) {
		const grid = Float32Array.from({ length: cells * cells }, rand);
		total += weight;
		for (let y = 0; y < n; y++) {
			for (let x = 0; x < n; x++) {
				const u = (x / n) * cells;
				const v = (y / n) * cells;
				const x0 = Math.floor(u);
				const y0 = Math.floor(v);
				const s = (t: number) => t * t * (3 - 2 * t);
				const fx = s(u - x0);
				const fy = s(v - y0);
				const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)]!;
				const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
				const low = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
				out[y * n + x]! += weight * (top * (1 - fy) + low * fy);
			}
		}
	}
	// Stretched to the full range, so thresholds mean a share of the area.
	let lo = Infinity;
	let hi = -Infinity;
	for (const v of out) {
		lo = Math.min(lo, v / total);
		hi = Math.max(hi, v / total);
	}
	const data = Uint8Array.from(out, (v) => Math.round((255 * (v / total - lo)) / (hi - lo)));
	const tex = new DataTexture(data, n, n, RedFormat);
	tex.wrapS = tex.wrapT = RepeatWrapping;
	tex.magFilter = LinearFilter;
	tex.minFilter = LinearMipmapLinearFilter;
	tex.generateMipmaps = true;
	tex.needsUpdate = true;
	return tex;
}

/** One place's light and air. Colours are sRGB hex; `ramp` runs from deepest shade to full sun and multiplies the surface colour. */
export interface Mood {
	/** Where the sun or moon stands: azimuth (0 = the camera's side) and elevation, radians. Behind the room, it draws shafts and long shadows towards the camera. */
	sun: { azimuth: number; elevation: number };
	ramp: readonly [number, number, number, number, number];
	/** Brightness of the ramp. */
	gain: number;
	/** Light the air adds over shade, so dark greens lean violet instead of going brown. */
	veil: number;
	/** Broken light: scale in metres, share of the floor in shade 0..1, softness, and drift in m/s. */
	gobo: { scale: number; cover: number; soft: number; drift: number };
	mist: { color: number; high: number; amount: number; height: number; far: number; edge: number };
	shaft: { color: number; strength: number };
	deep: { low: number; high: number; tree: number };
	grade: { saturation: number; contrast: number; vignette: number };
	glow: number;
}

export const ATMOSPHERE = {
	atmTime: { value: 0 },
	/** 0 smooth, 1 ordered dither fixed to the world, 2 to the pixel grid. */
	atmDither: { value: 0 },
	/** Dither cell in metres. */
	atmCell: { value: 0.05 },
	/** 0 leaves three's own lighting alone. */
	atmOn: { value: 0 },
	atmRamp: { value: Array.from({ length: 5 }, () => new Vector3()) },
	atmVeil: { value: new Color() },
	atmSun: { value: new Vector3(0, 1, 0) },
	atmSunColor: { value: new Vector3(1, 1, 1) },
	atmGobo: { value: new Vector4(10, 0.5, 0.2, 0.2) },
	atmNoise: { value: null as DataTexture | null },
	atmMistLow: { value: new Color() },
	atmMistHigh: { value: new Color() },
	/** amount, height, far, edge. */
	atmMist: { value: new Vector4() },
	atmRoom: { value: new Vector2(10, 10) },
	atmGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new Vector4(0, -99, 0, 0)) },
	atmGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new Vector3()) },
	atmFocus: { value: 16.5 },
};

export type AtmosphereUniforms = typeof ATMOSPHERE;

/** Dither, broken light and mist, shared by the materials and the post passes. */
export const ATMOSPHERE_GLSL = /* glsl */ `
uniform float atmTime;
uniform float atmDither;
uniform float atmCell;
uniform float atmOn;
uniform vec3 atmSun;
uniform vec4 atmGobo;
uniform sampler2D atmNoise;
uniform vec3 atmMistLow;
uniform vec3 atmMistHigh;
uniform vec4 atmMist;
uniform vec2 atmRoom;
uniform float atmFocus;

// 4x4 Bayer threshold of a whole-numbered cell, 0..1, without a table.
float atmBayer(vec2 c) {
	vec2 a = mod(c, 2.0);
	vec2 b = mod(floor(c * 0.5), 2.0);
	return (4.0 * mod(3.0 * a.y + 2.0 * a.x * (1.0 - 2.0 * a.y) + 0.0, 4.0) + mod(3.0 * b.y + 2.0 * b.x * (1.0 - 2.0 * b.y), 4.0) + 0.5) / 16.0;
}

// The cell under this fragment, in cells: across the surface's own plane, so it stays put when the camera moves.
vec2 atmPlane(vec3 w, vec3 n) {
	vec3 a = abs(n);
	return (a.y > 0.5 ? w.xz : a.x > a.z ? w.zy : w.xy) / atmCell;
}

// Turn a 0..1 fraction between two bands into a dither pattern, with each cell's edges filtered to a pixel.
float atmSplit(float f, vec2 p, vec2 fw) {
	if (atmDither < 0.5) return f;
	// Mostly flat bands with a dithered seam, as a painter would lay them.
	f = clamp((f - 0.5) * 2.1 + 0.5, 0.0, 1.0);
	if (atmDither > 1.5) return step(atmBayer(floor(gl_FragCoord.xy)), f);
	vec2 q = p - 0.5;
	vec2 i = floor(q);
	vec2 k = clamp((q - i - 0.5) / max(fw, vec2(1e-3)) + 0.5, 0.0, 1.0);
	float s = mix(
		mix(step(atmBayer(i), f), step(atmBayer(i + vec2(1.0, 0.0)), f), k.x),
		mix(step(atmBayer(i + vec2(0.0, 1.0)), f), step(atmBayer(i + 1.0), f), k.x), k.y);
	return mix(s, f, smoothstep(0.55, 1.0, max(fw.x, fw.y)));
}

// Resolve a 0..1 value into \`bands\` steps.
float atmBand(float v, float bands, vec2 p, vec2 fw) {
	if (atmDither < 0.5) return v;
	float x = clamp(v, 0.0, 1.0) * bands;
	float i = floor(x);
	return (i + atmSplit(x - i, p, fw)) / bands;
}

// Sun let through the leaves (or clouds) on its way to \`w\`: 0 shade, 1 open.
float atmGoboAt(vec3 w) {
	vec2 at = w.xz - atmSun.xz / max(atmSun.y, 0.2) * w.y;
	vec2 drift = vec2(0.8, 0.45) * atmTime * atmGobo.w;
	float a = texture2D(atmNoise, (at + drift) / (atmGobo.x * 8.0)).r;
	float b = texture2D(atmNoise, (at.yx * 1.7 - drift * 0.6) / (atmGobo.x * 8.0) + 0.37).r;
	// Wide openings, broken at their rims by smaller leaves.
	float leaf = texture2D(atmNoise, (at + drift * 1.6) / (atmGobo.x * 2.6) + 0.71).r;
	return smoothstep(atmGobo.y - atmGobo.z, atmGobo.y + atmGobo.z, a * 0.5 + b * 0.3 + leaf * 0.2);
}

// How much mist lies over \`w\`, 0..1. It pools low, thickens far off and closes in past the walls.
float atmMistAt(vec3 w, float depth) {
	vec2 drift = vec2(0.35, 0.12) * atmTime;
	float n = texture2D(atmNoise, (w.xz + drift) / 46.0).r * 0.65 + texture2D(atmNoise, (w.xz * 1.3 - drift * 1.7) / 21.0).r * 0.35;
	float low = 1.0 - smoothstep(0.0, atmMist.y, w.y);
	float pooled = atmMist.x * low * smoothstep(0.32, 0.72, n);
	float far = atmMist.z * smoothstep(atmFocus - 2.0, atmFocus + 14.0, depth);
	vec2 past = max(abs(w.xz) - atmRoom, 0.0);
	float edge = atmMist.w * smoothstep(0.5, 9.0, length(past) - w.y * 0.5 + (n - 0.5) * 4.0);
	return clamp(1.0 - (1.0 - pooled) * (1.0 - far) * (1.0 - edge), 0.0, 1.0);
}
`;

const FOG_PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vAtmWorld;
#endif
`;
const FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vAtmWorld = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
#endif
`;
const FOG_PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform float fogNear;
	uniform float fogFar;
	varying float vFogDepth;
	varying vec3 vAtmWorld;
	${ATMOSPHERE_GLSL}
	uniform vec3 atmRamp[ 5 ];
	uniform vec3 atmSunColor;
	uniform vec3 atmVeil;
	uniform vec4 atmGlowPos[ ${MAX_GLOWS} ];
	uniform vec3 atmGlowColor[ ${MAX_GLOWS} ];

	vec3 atmRampAt( float v, vec2 p, vec2 fw ) {
		float x = clamp( v, 0.0, 1.0 ) * 4.0;
		int i = int( min( floor( x ), 3.0 ) );
		float f = atmSplit( x - float( i ), p, fw );
		return mix( atmRamp[ i ], atmRamp[ i + 1 ], f );
	}
#endif
`;

/** Replaces the plain diffuse light with the mood's ramp, then adds the warm lights. */
const PAINT = /* glsl */ `
#if defined( USE_FOG ) && defined( STANDARD )
if ( atmOn > 0.5 ) {
	vec3 atmN = normalize( cross( dFdx( vAtmWorld ), dFdy( vAtmWorld ) ) );
	vec2 atmP = atmPlane( vAtmWorld, atmN );
	vec2 atmFw = fwidth( atmP );
	vec3 atmBase = diffuseColor.rgb;
	float atmTop = max( atmBase.r, max( atmBase.g, atmBase.b ) );
	vec3 atmIrr = reflectedLight.directDiffuse * PI / max( atmBase * ( 1.0 - metalnessFactor * 0.96 ) * atmSunColor, vec3( 1e-3 ) );
	// Read the light off the surface's strongest channel, where the division is steadiest.
	float atmLit = atmTop == atmBase.r ? atmIrr.r : atmTop == atmBase.g ? atmIrr.g : atmIrr.b;
	atmLit = clamp( atmLit, 0.0, 1.0 );
	vec3 atmNw = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
	float atmGate = atmGoboAt( vAtmWorld );
	#ifdef ATM_FIGURE
		// Figures keep most of their light in any shade, and none of the pattern.
		atmLit = mix( atmLit, 1.0, 0.18 ) * mix( 0.72, 1.0, atmGate );
		float atmV = 0.3 + 0.12 * atmNw.y + atmLit * 0.62;
		vec3 atmLight = mix( atmRamp[ 0 ], atmRamp[ 4 ], 0.0 );
		float atmX = clamp( atmV, 0.0, 1.0 ) * 4.0;
		int atmI = int( min( floor( atmX ), 3.0 ) );
		atmLight = mix( atmRamp[ atmI ], atmRamp[ atmI + 1 ], atmX - float( atmI ) );
		float atmL = dot( atmLight, vec3( 0.3, 0.59, 0.11 ) );
		// Nearer white light, so the family's colours hold in every mood.
		atmLight = mix( atmLight, vec3( atmL ), 0.35 ) + 0.16;
	#else
		float atmV = 0.17 + 0.13 * atmNw.y + atmLit * mix( 0.12, 0.86, atmGate );
		// Broad brush strokes: the light is never quite even across a floor.
		atmV += ( texture2D( atmNoise, vAtmWorld.xz / 19.0 + vAtmWorld.y * 0.11 ).r - 0.5 ) * 0.22;
		vec3 atmLight = atmRampAt( atmV, atmP, atmFw );
	#endif
	// Firelight on a green floor would go olive: half of it lands as its own colour.
	vec3 atmWarmBase = mix( atmBase, vec3( dot( atmBase, vec3( 0.3, 0.59, 0.11 ) ) + 0.04 ), 0.6 );
	vec3 atmFire = vec3( 0.0 );
	for ( int i = 0; i < ${MAX_GLOWS}; i ++ ) {
		vec4 g = atmGlowPos[ i ];
		if ( g.w <= 0.0 ) continue;
		vec3 to = g.xyz - vAtmWorld;
		float d = length( to );
		float a = clamp( 1.0 - d / g.w, 0.0, 1.0 );
		a = a * a * ( 0.45 + 0.55 * clamp( dot( atmNw, to / max( d, 1e-3 ) ), 0.0, 1.0 ) ) * 1.25;
		#ifndef ATM_FIGURE
			a = atmBand( a, 5.0, atmP, atmFw );
		#endif
		atmFire += atmGlowColor[ i ] * a;
	}
	totalDiffuse = atmBase * atmLight + atmWarmBase * atmFire + atmVeil * ( 1.0 - clamp( dot( atmLight, vec3( 0.34 ) ) * 1.4, 0.0, 1.0 ) );
	totalSpecular *= mix( 0.25, 0.8, atmGate );
}
#endif
`;

const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	if ( atmOn > 0.5 ) {
		vec3 atmFn = normalize( cross( dFdx( vAtmWorld ), dFdy( vAtmWorld ) ) );
		vec2 atmFp = atmPlane( vAtmWorld, atmFn );
		float atmM = atmMistAt( vAtmWorld, vFogDepth );
		#ifdef ATM_FIGURE
			atmM *= 0.45;
		#else
			atmM = atmBand( atmM, 7.0, atmFp + 0.5, fwidth( atmFp ) );
		#endif
		vec3 atmMc = mix( atmMistLow, atmMistHigh, clamp( atmM * 1.1, 0.0, 1.0 ) );
		#ifdef ATM_ADDITIVE
			gl_FragColor.rgb *= 1.0 - atmM * 0.5;
		#else
			gl_FragColor.rgb = mix( gl_FragColor.rgb, atmMc, atmM );
		#endif
	} else {
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
	}
#endif
`;

let installed = false;

/** Teach every built-in material the painted light and the mist. Call once, before anything is drawn. */
export function installAtmosphere(): void {
	if (installed) return;
	installed = true;
	ATMOSPHERE.atmNoise.value = noiseTexture();
	ShaderChunk.fog_pars_vertex = FOG_PARS_VERTEX;
	ShaderChunk.fog_vertex = FOG_VERTEX;
	ShaderChunk.fog_pars_fragment = FOG_PARS_FRAGMENT;
	// The mist goes on before tone mapping, so it looks the same with and without the post passes.
	ShaderChunk.fog_fragment = '';
	ShaderChunk.opaque_fragment += FOG_FRAGMENT;
	ShaderChunk.transmission_fragment = PAINT + ShaderChunk.transmission_fragment;
	Material.prototype.onBeforeCompile = function (this: Material, shader: WebGLProgramParametersWithUniforms) {
		joinAtmosphere(this, shader);
	};
	Material.prototype.customProgramCacheKey = function (this: Material) {
		return atmosphereKey(this);
	};
}

const isFigure = (m: Material) => m.userData.figure === true;

export function atmosphereKey(m: Material): string {
	return `atm:${isFigure(m)}:${m.blending}`;
}

/** Give a compiling material the shared uniforms. A material with its own `onBeforeCompile` calls this from it. */
export function joinAtmosphere(m: Material, shader: WebGLProgramParametersWithUniforms): void {
	Object.assign(shader.uniforms, ATMOSPHERE);
	let defines = '';
	if (isFigure(m)) defines += '#define ATM_FIGURE\n';
	if (m.blending === 2) defines += '#define ATM_ADDITIVE\n';
	shader.fragmentShader = defines + shader.fragmentShader;
}

const colour = new Color();

/** Set the light and air to a mood. */
export function applyMood(scene: Scene, mood: Mood, sun: Vector3, sunColor: Color, sunIntensity: number): void {
	mood.ramp.forEach((hex, i) => {
		colour.setHex(hex).multiplyScalar(mood.gain);
		ATMOSPHERE.atmRamp.value[i]!.set(colour.r, colour.g, colour.b);
	});
	ATMOSPHERE.atmVeil.value.setHex(mood.veil);
	ATMOSPHERE.atmSun.value.copy(sun).normalize();
	ATMOSPHERE.atmSunColor.value.set(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(sunIntensity);
	ATMOSPHERE.atmGobo.value.set(mood.gobo.scale, mood.gobo.cover, mood.gobo.soft, mood.gobo.drift);
	ATMOSPHERE.atmMistLow.value.setHex(mood.mist.color);
	ATMOSPHERE.atmMistHigh.value.setHex(mood.mist.high);
	ATMOSPHERE.atmMist.value.set(mood.mist.amount, mood.mist.height, mood.mist.far, mood.mist.edge);
	if (!scene.fog) scene.fog = new Fog(0x000000, 1000, 2000);
}
