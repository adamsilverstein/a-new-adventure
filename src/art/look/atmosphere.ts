import {
	AdditiveBlending,
	BackSide,
	Color,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	Material,
	RedFormat,
	RepeatWrapping,
	ShaderChunk,
	Vector2,
	Vector3,
	Vector4,
	type WebGLProgramParametersWithUniforms,
} from 'three';

/** Most warm lights (torches, campfires, lanterns) one room can show at once. */
export const MAX_GLOWS = 8;

/** Most doorways one room keeps clear of mist. */
export const MAX_DOORS = 5;

/** Metres from the eye to the heir (camera/'s rig), where mist far off begins. */
const FOCUS = 16.5;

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

/**
 * The shared uniforms behind the painted light and the mist, like `RIM`: one
 * set for every material and the post passes. `air.ts` is their only writer.
 */
export const ATMOSPHERE = {
	/** Seconds of drift so far; it stands still under reduced motion. */
	atmTime: { value: 0 },
	/** 0 leaves three's own lighting alone: the painted set pieces, and tools that draw the kit. */
	atmOn: { value: 0 },
	/** 1 breaks the edges of light and mist into an ordered dither fixed to the world, 0 keeps them smooth. */
	atmDither: { value: 1 },
	/** Dither cell in metres. */
	atmCell: { value: 0.05 },
	/** Light on a surface from deepest shade to full sun; multiplies its colour. */
	atmRamp: { value: Array.from({ length: 5 }, () => new Color()) },
	/** Light the air itself adds over shade. */
	atmVeil: { value: new Color() },
	/** Unit vector towards the sun or moon, and its colour times intensity. */
	atmSun: { value: new Vector3(0, 1, 0) },
	atmSunColor: { value: new Color(1, 1, 1) },
	/** Broken light: size of an opening in metres, share in shade, softness, drift in m/s. */
	atmGobo: { value: new Vector4(10, 0, 0.2, 0.2) },
	/** The one strong light of a room: a point its middle passes through (x, z), half its width in metres, and how strong it is, 0 for none. It lies along the sun's own direction. */
	atmLane: { value: new Vector4(0, 0, 1, 0) },
	atmLaneColor: { value: new Color() },
	atmNoise: { value: null as DataTexture | null },
	atmMistLow: { value: new Color() },
	atmMistHigh: { value: new Color() },
	/** Pooled amount, height in metres, far amount, amount past the walls. */
	atmMist: { value: new Vector4() },
	/** How much of the mist shows, 0 to 1: it comes and goes with the quality step. */
	atmHaze: { value: 1 },
	/** Colour and strength of the sun shafts drawn in the materials, for the steps without their screen pass. Black is off. */
	atmBeams: { value: new Color(0, 0, 0) },
	/** The room's half-size. */
	atmRoom: { value: new Vector2(10, 10) },
	/** Doorways, where the mist parts so an exit is never lost in it. Far away when unused. */
	atmDoors: { value: Array.from({ length: MAX_DOORS }, () => new Vector2(1e4, 1e4)) },
	/** Warm lights: position and reach, colour times strength. A reach of 0 is off. */
	atmGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new Vector4()) },
	atmGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new Color()) },
	/** Edge light on enemies and villagers, so dark fur parts from dark ground. */
	atmRim: { value: new Color() },
	/** Undoes the mood's muting on figures before the grade lays it on, so the heir and enemies keep their colours. */
	atmKeep: { value: 1 },
	/** How much brighter an enemy's outline is drawn: more in the duller places, where it has to do more of the work. */
	atmInk: { value: 1 },
	/** How much further out an outline is drawn, across and up, in halves of the screen. For the last quality step (#691). */
	atmInkWide: { value: new Vector2() },
	/** Light on enemies' legs and feet, which have no outline: under 1 where the ground is pale, over 1 where it is dark. */
	atmFooting: { value: 1 },
	/** Rain lies on the ground, 0 or 1. */
	atmWet: { value: 0 },
	/** How much of its own colour pale, shallow water keeps. */
	atmShallows: { value: 1 },
	/** Saturation graded in the material, for the rungs without post passes. Below 0 is off. */
	atmSaturation: { value: -1 },
	/** 1 while drawing for the post passes, 0 straight to the screen. */
	atmPost: { value: 0 },
	/**
	 * 1 while the last quality step draws straight to the canvas with the shaders made for the post passes' target:
	 * the material then tone maps for itself. `sky.ts` sets it for that one draw.
	 */
	atmScreen: { value: 0 },
	/** On the last quality step, the room's own tone laid over three's light, and how much of its colour a surface keeps. */
	atmTint: { value: new Color(1, 1, 1) },
	atmTone: { value: 1 },
	/** And a flat share of the room's mist, which that step doesn't draw. Black is none. */
	atmWash: { value: new Color(0, 0, 0) },
	/** And how much brighter figures are drawn there, to stand out from ground that is dimmer for it. */
	atmLift: { value: 1 },
};

/** The helpers shared by the materials and the post passes. */
export const ATMOSPHERE_GLSL = /* glsl */ `
uniform float atmTime;
uniform float atmDither;
uniform float atmCell;
uniform vec3 atmSun;
uniform vec4 atmGobo;
uniform vec4 atmLane;
uniform sampler2D atmNoise;
uniform vec4 atmMist;
uniform float atmHaze;
uniform vec3 atmBeams;
uniform vec2 atmRoom;
uniform vec2 atmDoors[${MAX_DOORS}];

// 4x4 Bayer threshold of a whole-numbered cell, 0..1, without a table.
float atmBayer(vec2 c) {
	vec2 a = mod(c, 2.0);
	vec2 b = mod(floor(c * 0.5), 2.0);
	return (4.0 * mod(3.0 * a.y + 2.0 * a.x * (1.0 - 2.0 * a.y), 4.0) + mod(3.0 * b.y + 2.0 * b.x * (1.0 - 2.0 * b.y), 4.0) + 0.5) / 16.0;
}

// Where a surface point falls on the dither grid, in cells: across the surface's own plane, so it stays put as the camera moves.
vec2 atmPlane(vec3 w, vec3 n) {
	vec3 a = abs(n);
	return (a.y > 0.5 ? w.xz : a.x > a.z ? w.zy : w.xy) / atmCell;
}

// A 0..1 fraction between two bands as flat colour with a dithered seam. Cell edges are filtered to a pixel, so nothing shimmers.
// "per" is how far f moves in a pixel: where light changes slowly the seam is drawn in, so dither edges the light and never covers a floor.
float atmSplit(float f, float per, vec2 p, vec2 fw) {
	if (atmDither < 0.5) return f;
	float across = per / max(max(fw.x, fw.y), 1e-3);
	f = (f - 0.5) * clamp(1.0 / max(across * 11.0, 1e-3), 2.8, 60.0) + 0.5;
	if (f <= 0.03 || f >= 0.97) return step(0.5, f);
	vec2 q = p - 0.5;
	vec2 i = floor(q);
	vec2 k = clamp((q - i - 0.5) / max(fw, vec2(1e-3)) + 0.5, 0.0, 1.0);
	float s = mix(
		mix(step(atmBayer(i), f), step(atmBayer(i + vec2(1.0, 0.0)), f), k.x),
		mix(step(atmBayer(i + vec2(0.0, 1.0)), f), step(atmBayer(i + 1.0), f), k.x), k.y);
	return mix(s, f, smoothstep(0.55, 1.0, max(fw.x, fw.y)));
}

float atmBand(float v, float bands, vec2 p, vec2 fw) {
	if (atmDither < 0.5) return v;
	float x = clamp(v, 0.0, 1.0) * bands;
	float per = fwidth(x);
	float i = floor(x);
	return (i + atmSplit(x - i, per, p, fw)) / bands;
}

// 1 in the middle of the room, where the fighting is, 0 along its walls.
float atmCalm(vec3 w) {
	vec2 d = abs(w.xz) / atmRoom;
	return 1.0 - smoothstep(0.35, 0.95, max(d.x, d.y));
}

// The room's one strong light, 0..1: a long lane from the sun or moon across the floor, its sides wandering a little.
float atmLaneAt(vec3 w) {
	if (atmLane.w <= 0.0) return 0.0;
	vec2 at = w.xz - atmSun.xz / max(atmSun.y, 0.2) * w.y - atmLane.xy;
	vec2 dir = normalize(atmSun.xz + 1e-4);
	float along = dot(at, dir);
	float n = texture2D(atmNoise, vec2(along, atmTime * 0.12) / 26.0).r - 0.5;
	float off = abs(dot(at, vec2(-dir.y, dir.x)) + n * 1.6) / atmLane.z;
	return atmLane.w * (1.0 - smoothstep(0.72, 1.18, off));
}

// Where the sunlight at a point came through the canopy.
vec2 atmCanopy(vec3 w) {
	vec2 at = w.xz - atmSun.xz / max(atmSun.y, 0.2) * w.y;
	vec2 dir = normalize(atmSun.xz + 1e-4);
	return vec2(dot(at, dir) * 0.42, dot(at, vec2(-dir.y, dir.x)));
}

// Sun let through the canopy (or the clouds) on its way to a point: 0 shade, 1 open. Openings are long pools lying along the light.
float atmGate(vec3 w) {
	if (atmGobo.y <= 0.0) return 1.0;
	vec2 q = atmCanopy(w);
	vec2 drift = vec2(0.83, 0.56) * atmTime * atmGobo.w;
	// The lowest quality steps go without the finer noise.
	float n = texture2D(atmNoise, (q + drift) / (atmGobo.x * 8.0)).r * 0.8 + 0.1;
	if (atmDither > 0.5) n += texture2D(atmNoise, (q.yx - drift * 0.7) / (atmGobo.x * 3.4) + 0.37).r * 0.2 - 0.1;
	return smoothstep(atmGobo.y - atmGobo.z, atmGobo.y + atmGobo.z, n);
}

// Sun shafts for the steps without their screen pass: one blurred look at the canopy part of the way up to the eye, for the pass's five sharp ones.
vec3 atmBeam(vec3 w) {
	if (atmBeams.r + atmBeams.g + atmBeams.b <= 0.0 || atmGobo.y <= 0.0) return vec3(0.0);
	vec3 toEye = normalize(cameraPosition - w);
	float span = clamp((6.0 - w.y) / max(toEye.y, 0.2), 0.0, 9.0);
	vec2 q = atmCanopy(w + toEye * span * 0.4) + vec2(0.83, 0.56) * atmTime * atmGobo.w;
	float n = textureLod(atmNoise, q / (atmGobo.x * 8.0), 2.5).r * 0.8 + 0.1;
	float open = smoothstep(atmGobo.y - atmGobo.z * 0.9, atmGobo.y + atmGobo.z * 3.0, n);
	// Thinner on the camera's side of the room, where it would lie like a cloth over the bushes in front.
	float near = mix(0.55, 1.0, smoothstep(12.0, 18.0, length(cameraPosition - w)));
	return atmBeams * smoothstep(0.05, 1.0, open * span * 0.095 * (1.0 - 0.45 * atmCalm(w))) * near;
}

// How much mist lies over a point, 0..1. It pools low, thickens far off and closes in past the walls.
float atmMistAt(vec3 w, float depth) {
	vec2 drift = vec2(0.33, 0.22) * atmTime;
	float n = texture2D(atmNoise, (w.xz + drift) / 46.0).r * 0.65 + 0.175;
	if (atmDither > 0.5) n += texture2D(atmNoise, (w.xz * 1.3 - drift * 1.7) / 21.0).r * 0.35 - 0.175;
	float low = 1.0 - smoothstep(0.0, atmMist.y, w.y);
	float pooled = atmMist.x * low * smoothstep(0.32, 0.72, n) * (1.0 - 0.55 * atmCalm(w));
	float door = 1e4;
	for (int i = 0; i < ${MAX_DOORS}; i++) {
		vec2 to = w.xz - atmDoors[i];
		door = min(door, dot(to, to));
	}
	float open = smoothstep(2.0, 16.0, door);
	pooled *= open;
	vec2 past = max(abs(w.xz) - atmRoom, 0.0);
	// Thin over the room itself, where things have to be found, and thick behind it.
	float far = atmMist.z * smoothstep(${(FOCUS - 2).toFixed(1)}, ${(FOCUS + 14).toFixed(1)}, depth) * mix(0.45 * open, 1.0, smoothstep(0.0, 2.5, length(past)));
	float edge = atmMist.w * smoothstep(0.5, 9.0, length(past) - w.y * 0.5 + (n - 0.5) * 4.0);
	return clamp(1.0 - (1.0 - pooled) * (1.0 - far) * (1.0 - edge), 0.0, 1.0) * atmHaze;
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
	#define ATM_AIR
	uniform float atmOn;
	uniform float atmSaturation;
	uniform float atmKeep;
	uniform float atmInk;
	uniform float atmFooting;
	uniform float atmWet;
	uniform float atmShallows;
	uniform float atmPost;
	uniform vec3 atmMistLow;
	uniform vec3 atmMistHigh;
	uniform vec3 atmRamp[ 5 ];
	uniform vec3 atmVeil;
	uniform vec3 atmRim;
	uniform vec3 atmSunColor;
	uniform vec3 atmLaneColor;
	uniform vec4 atmGlowPos[ ${MAX_GLOWS} ];
	uniform vec3 atmGlowColor[ ${MAX_GLOWS} ];

	vec2 atmCells() {
		#ifdef ATM_GROUND
			return vAtmWorld.xz / atmCell;
		#else
			return atmPlane( vAtmWorld, cross( dFdx( vAtmWorld ), dFdy( vAtmWorld ) ) / max( length( cross( dFdx( vAtmWorld ), dFdy( vAtmWorld ) ) ), 1e-9 ) );
		#endif
	}
#endif
`;

/** Replaces the lit colour with the mood's ramp and adds the warm lights. Shared by the Standard and Lambert shaders. */
const PAINT = /* glsl */ `
#if defined( USE_FOG ) && ( defined( STANDARD ) || defined( LAMBERT ) )
if ( atmOn > 0.5 ) {
	vec3 atmBase = diffuseColor.rgb;
	#ifdef STANDARD
		float atmMatte = 1.0 - metalnessFactor * 0.96;
	#else
		float atmMatte = 1.0;
	#endif
	// The sun's share comes back off the surface's strongest channel, where the division is steadiest: angle and shadow, no colour.
	vec3 atmIrr = reflectedLight.directDiffuse * PI / max( atmBase * atmMatte * atmSunColor, vec3( 1e-3 ) );
	float atmTop = max( atmBase.r, max( atmBase.g, atmBase.b ) );
	float atmLit = clamp( atmTop == atmBase.r ? atmIrr.r : atmTop == atmBase.g ? atmIrr.g : atmIrr.b, 0.0, 1.0 );
	vec3 atmN = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
	// Fighting ground gets a steady half light; the pools and the dark keep to the edges.
	// Where one strong light crosses the room, everything beside it stands a step back.
	float atmOpen = mix( atmGate( vAtmWorld ), 0.62, 0.7 * atmCalm( vAtmWorld ) * step( 0.001, atmGobo.y ) ) * ( 1.0 - 0.3 * atmLane.w );
	float atmKey = atmLaneAt( vAtmWorld );
	atmOpen = max( atmOpen, atmKey );
	#ifdef ATM_FIGURE
		// Figures keep most of their light in any shade, and none of the pattern.
		float atmV = 0.32 + 0.12 * atmN.y + mix( atmLit, 1.0, 0.18 ) * mix( 0.45, 0.62, atmOpen );
	#else
		float atmV = 0.17 + 0.13 * atmN.y + atmLit * mix( 0.12, 0.86, atmOpen );
		vec2 atmP = atmCells();
		vec2 atmFw = fwidth( atmP );
	#endif
	float atmX = clamp( atmV, 0.0, 1.0 ) * 4.0;
	float atmPer = fwidth( atmX );
	int atmI = int( min( floor( atmX ), 3.0 ) );
	float atmF = atmX - float( atmI );
	#ifndef ATM_FIGURE
		atmF = atmSplit( atmF, atmPer, atmP, atmFw );
	#endif
	vec3 atmLight = mix( atmRamp[ atmI ], atmRamp[ atmI + 1 ], atmF );
	#ifndef ATM_FIGURE
		atmLight = mix( atmLight, atmLaneColor * mix( 0.3, 1.0, atmLit ), atmBand( atmKey, 3.0, atmP + 0.5, atmFw ) );
	#endif
	float atmL = dot( atmLight, vec3( 0.3, 0.59, 0.11 ) );
	#ifdef ATM_FIGURE
		// Nearer white light, so the family's colours and each enemy's own hold in every mood.
		atmLight = mix( atmLight, vec3( atmL ), 0.35 ) + 0.14;
		atmBase = max( mix( vec3( dot( atmBase, vec3( 0.2126, 0.7152, 0.0722 ) ) ), atmBase, atmKeep ), 0.0 );
		#ifdef ATM_HEIR
			// The one everybody looks for: a step brighter than anything round them.
			atmLight = mix( atmLight, vec3( atmL ), 0.4 ) * 1.2 + 0.16;
		#else
			// Legs, not the back of whoever has gone down.
			atmLight *= mix( atmFooting, 1.0, max( smoothstep( 0.1, 0.75, vAtmWorld.y ), clamp( atmN.y * 1.6, 0.0, 1.0 ) ) );
		#endif
	#endif
	vec3 atmFire = vec3( 0.0 );
	float atmHeat = 0.0;
	for ( int i = 0; i < ${MAX_GLOWS}; i ++ ) {
		vec4 g = atmGlowPos[ i ];
		if ( g.w <= 0.0 ) break;
		vec3 to = g.xyz - vAtmWorld;
		float d = length( to );
		float a = clamp( 1.0 - d / g.w, 0.0, 1.0 );
		if ( a <= 0.0 ) continue;
		a = a * a * ( 0.45 + 0.55 * clamp( dot( atmN, to / max( d, 1e-3 ) ), 0.0, 1.0 ) ) * 1.25;
		atmFire += atmGlowColor[ i ] * a;
		atmHeat += a;
	}
	#ifndef ATM_FIGURE
		// Bands near the flame, fading smoothly further out: the last band would end in a hard line across the grass.
		float atmH = atmHeat * 0.7;
		atmFire *= mix( 1.0, atmBand( atmH, 5.0, atmP, atmFw ) / max( atmH, 1e-3 ), smoothstep( 0.15, 0.45, atmH ) );
	#endif
	// Firelight on green would go olive, so half of it lands as its own colour.
	vec3 atmWarm = mix( atmBase, vec3( dot( atmBase, vec3( 0.3, 0.59, 0.11 ) ) + 0.04 ), 0.6 );
	reflectedLight.directDiffuse = atmBase * atmLight + atmWarm * atmFire + atmVeil * ( 1.0 - clamp( atmL * 1.4, 0.0, 1.0 ) );
	reflectedLight.indirectDiffuse = vec3( 0.0 );
	#ifndef ATM_FIGURE
		if ( atmWet > 0.0 && vAtmWorld.y < 0.1 && atmN.y > 0.7 ) {
			// Bare earth and paving darken under a thin even shine; grass hardly changes. Here and there a small puddle, darker still, with the sky along its edge.
			float atmBare = smoothstep( 0.02, 0.07, atmBase.r - atmBase.g );
			float atmPool = texture2D( atmNoise, vAtmWorld.xz / 6.0 ).r;
			float atmEdge = smoothstep( 0.665, 0.675, atmPool ) * ( 1.0 - smoothstep( 0.685, 0.695, atmPool ) );
			vec3 atmSky = atmMistHigh * dot( atmLight, vec3( 0.3, 0.59, 0.11 ) );
			float atmIn = smoothstep( 0.67, 0.68, atmPool );
			reflectedLight.directDiffuse *= mix( 0.96, mix( 0.84, 0.42, atmIn ), atmBare );
			reflectedLight.directDiffuse += atmSky * atmBare * ( 0.07 + 0.06 * atmIn + 0.2 * atmEdge );
		}
	#endif
	reflectedLight.directSpecular *= mix( 0.25, 0.8, atmOpen );
	#ifdef ATM_RIM
		float atmFace = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
		// Along the edge only: from a low camera a broad back is all glancing faces, and a wider light turns a troll white.
		reflectedLight.directDiffuse += atmRim * 1.15 * atmFace * atmFace * smoothstep( 0.45, 0.85, atmFace ) * ( 0.35 + 0.65 * clamp( atmN.y + 0.35, 0.0, 1.0 ) );
	#endif
}
#endif
`;

/** The mist, laid on before tone mapping so it looks the same with and without the post passes. */
const MIST = /* glsl */ `
#ifdef USE_FOG
	if ( atmOn > 0.5 ) {
		// Mist and sunbeams stop at the ground. Down a pit there is only dark, so that it always reads as a drop.
		float atmAbove = smoothstep( -0.55, -0.2, vAtmWorld.y );
		#ifndef ATM_CLEAR
			float atmM = atmMistAt( vAtmWorld, vFogDepth ) * atmAbove;
			#ifdef ATM_FIGURE
				atmM *= 0.12;
			#else
				vec2 atmMp = atmCells();
				atmM = atmBand( atmM, 7.0, atmMp + 0.5, fwidth( atmMp ) );
			#endif
			#ifdef ATM_ADDITIVE
				gl_FragColor.rgb *= 1.0 - atmM * 0.5;
			#else
				gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( atmMistLow, atmMistHigh, clamp( atmM * 1.1, 0.0, 1.0 ) ), atmM );
				#ifdef ATM_FIGURE
					// As much of a beam as the screen pass lets over a figure.
					gl_FragColor.rgb += atmBeam( vAtmWorld ) * 0.35;
				#else
					gl_FragColor.rgb += atmBeam( vAtmWorld );
				#endif
			#endif
		#endif
		#ifdef OPAQUE
			// Alpha counts what is laid over the scene (warnings, exits, pins), so contact shade never falls on them.
			#ifdef ATM_FIGURE
				// Most of a sunbeam passes a figure by, or a crossing of beams washes it out.
				gl_FragColor.a = 1.0 - atmPost * 0.35;
			#else
				gl_FragColor.a = 1.0 - atmPost * atmAbove;
			#endif
		#endif
		#ifdef ATM_INK
			gl_FragColor.rgb = max( mix( vec3( dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gl_FragColor.rgb, atmKeep ), 0.0 ) * atmInk;
		#endif
		if ( atmSaturation >= 0.0 ) gl_FragColor.rgb = atmMute( gl_FragColor.rgb, atmSaturation );
	} else {
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
	}
#endif
`;

/** Muted colour, but reds and golds keep theirs: warnings, coins and the family's cape. */
export const MUTE_GLSL = /* glsl */ `
vec3 atmMute(vec3 c, float saturation) {
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	float warm = smoothstep(0.25, 0.6, (c.r - max(c.g * 0.8, c.b)) / max(c.r, 1e-3));
	return max(mix(vec3(l), c, mix(saturation, 1.05, warm)), 0.0);
}
`;

/** Tone map and encode for the screen, for the last post pass and for materials drawn without it. */
export const SCREEN_GLSL = /* glsl */ `
// Khronos PBR Neutral, the renderer's own tone map (NeutralToneMapping).
vec3 atmNeutral(vec3 color) {
	const float startCompression = 0.8 - 0.04;
	const float desaturation = 0.15;
	float x = min(color.r, min(color.g, color.b));
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max(color.r, max(color.g, color.b));
	if (peak < startCompression) return color;
	float d = 1.0 - startCompression;
	float newPeak = 1.0 - d * d / (peak + d - startCompression);
	color *= newPeak / peak;
	float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
	return mix(color, vec3(newPeak), g);
}
vec3 atmSrgb(vec3 c) {
	return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;

/** In every built-in shader through `common`, fogged or not. The define tells the few that go without it. */
const SCREEN_PARS = /* glsl */ `
#define ATM_SCREEN
uniform float atmScreen;
uniform vec3 atmTint;
uniform float atmTone;
uniform vec3 atmWash;
uniform float atmLift;
${SCREEN_GLSL}
`;
const TO_SCREEN = /* glsl */ `
#ifdef ATM_SCREEN
	if ( atmScreen > 0.5 ) {
		#if ! defined( ATM_FIGURE ) && ( defined( STANDARD ) || defined( LAMBERT ) )
			gl_FragColor.rgb = mix( vec3( dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gl_FragColor.rgb, atmTone ) * atmTint + atmWash;
		#elif defined( ATM_FIGURE )
			gl_FragColor.rgb *= atmLift;
		#endif
		gl_FragColor.rgb = atmSrgb( clamp( atmNeutral( gl_FragColor.rgb ), 0.0, 1.0 ) );
		#if ! defined( ATM_FIGURE ) && ! defined( ATM_CLEAR )
			// Some of the contrast the shadows gave. The heir, enemies and warnings keep their colours.
			// By brightness alone: channel by channel it would turn dark brown red. And by a share, so a night room never goes black.
			gl_FragColor.rgb = min( gl_FragColor.rgb * clamp( 1.0 + ( dot( gl_FragColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) - 0.35 ) * 0.6, 0.85, 1.15 ), 1.0 );
		#endif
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
	ShaderChunk.fog_pars_fragment = FOG_PARS_FRAGMENT.replace('vec2 atmCells()', `${MUTE_GLSL}\n\tvec2 atmCells()`);
	ShaderChunk.fog_fragment = '';
	ShaderChunk.common += SCREEN_PARS;
	// Shadows go off by their strength, so that no shader is built again. Without them, don't look them up either: five reads a pixel.
	ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replaceAll('bool frustumTest = ', 'bool frustumTest = shadowIntensity > 0.0 && ');
	ShaderChunk.colorspace_fragment += TO_SCREEN;
	ShaderChunk.opaque_fragment += MIST;
	ShaderChunk.aomap_fragment = PAINT + ShaderChunk.aomap_fragment;
	const join = function (this: Material, shader: WebGLProgramParametersWithUniforms) {
		joinAtmosphere(this, shader);
	};
	Material.prototype.onBeforeCompile = join;
	Material.prototype.customProgramCacheKey = function (this: Material) {
		// As three's own key does: a material with its own hook never shares a program with one that has none.
		return this.onBeforeCompile === join ? atmosphereKey(this) : `${atmosphereKey(this)}:${this.onBeforeCompile.toString()}`;
	};
}

/** What a material tells the atmosphere about itself, in `userData.air`. */
export type AirRole =
	/** An enemy, guardian or villager: steady light, no dither, and an edge light. */
	| 'figure'
	/** The heir: as a figure, with the edge from `withRim` instead. */
	| 'heir'
	/** Grass and other small things on the floor: dithered as part of it, not blade by blade. */
	| 'ground';

/** Mark a material's part in the atmosphere. Call before it is first drawn. Returns the same material. */
export function withAir<M extends Material>(material: M, role: AirRole): M {
	material.userData.air = role;
	return material;
}

/** Unlit see-through things (warnings, lit exits, swing arcs, pins) and outlines are signs, not scenery: no mist on them. */
const isSign = (m: Material): boolean => 'isMeshBasicMaterial' in m && (m.transparent || m.side === BackSide);

/** Drawn inside out round a figure, in one colour. The sky's dome and the portrait's backdrop are inside out too, but painted. */
const isOutline = (m: Material): boolean => isSign(m) && m.side === BackSide && !m.vertexColors;

/** Push an outline out across the screen, by as many pixels on a far thin arm as on a near thick belly. */
export function widenInk(vertexShader: string): string {
	return `uniform vec2 atmInkWide;\n${vertexShader}`.replace(
		'#include <project_vertex>',
		`#include <project_vertex>
	vec3 inkOut = normalMatrix * normal;
	gl_Position.xy += inkOut.xy / max( length( inkOut ), 1e-5 ) * atmInkWide * gl_Position.w;`,
	);
}

/** For a material with its own `onBeforeCompile`: put this in its `customProgramCacheKey`. */
export function atmosphereKey(m: Material): string {
	return `atm:${String(m.userData.air ?? '')}:${isSign(m) ? (m.side === BackSide ? 2 : 1) : 0}:${m.blending === AdditiveBlending ? 1 : 0}`;
}

/** For a material with its own `onBeforeCompile`: call this from it to join the shared uniforms. */
export function joinAtmosphere(m: Material, shader: WebGLProgramParametersWithUniforms): void {
	Object.assign(shader.uniforms, ATMOSPHERE);
	const role = m.userData.air as AirRole | undefined;
	const defines = [
		role === 'figure' || role === 'heir' ? 'ATM_FIGURE' : null,
		role === 'figure' ? 'ATM_RIM' : null,
		role === 'heir' ? 'ATM_HEIR' : null,
		role === 'ground' ? 'ATM_GROUND' : null,
		isSign(m) ? 'ATM_CLEAR' : null,
		isSign(m) && m.side === BackSide ? 'ATM_INK' : null,
		m.blending === AdditiveBlending ? 'ATM_ADDITIVE' : null,
	];
	if (isOutline(m)) shader.vertexShader = widenInk(shader.vertexShader);
	shader.fragmentShader = defines.filter((d) => d !== null).map((d) => `#define ${d}\n`).join('') + shader.fragmentShader;
}
