import {
	type Camera,
	Color,
	DepthTexture,
	HalfFloatType,
	Mesh,
	NearestFilter,
	OrthographicCamera,
	PlaneGeometry,
	type Scene,
	ShaderMaterial,
	UnsignedIntType,
	Vector2,
	type WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import { type LookPalette, PALETTES } from './palettes';

/** One look: a low-res render, quantized to a palette with ordered dithering and an optional outline. */
export interface PixelLookSettings {
	/** Low-res render width; height follows the canvas aspect. */
	width: number;
	palette: LookPalette;
	/** Bayer dither strength in palette steps, 0 = none. */
	dither: number;
	/** Dark 1 px outline where depth jumps. */
	outline: boolean;
	/** Match colours by redmean distance, which keeps muted reds apart from golds, instead of luma-weighted. */
	redmean: boolean;
	/** Exposure and warmth before quantizing (the painted look lifts and warms the light). */
	exposure: number;
	warmth: number;
	/**
	 * Pull orange-reds toward red before quantizing, 0 = off. The translucent
	 * ancestor's sash renders as a rust only a little redder than its ochre body;
	 * this pushes it to the family red and leaves the body, greens and blues alone.
	 */
	redPull: number;
}

export const LOOKS = {
	/** Set pieces: 480 wide, the warm painted palette, soft dither, no outline. */
	painted: { width: 480, palette: 'painted64', dither: 0.45, outline: false, redmean: false, exposure: 1.12, warmth: 0.08, redPull: 0 },
	/** The chest close-up: the game's own light, unwarmed, so the ancestor keeps the family colours (D42). */
	chest: { width: 480, palette: 'chest64', dither: 0, outline: false, redmean: true, exposure: 1, warmth: 0, redPull: 0.9 },
} satisfies Record<string, PixelLookSettings>;

const MAX_COLOURS = 64;

const QUANTIZE = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 resolution;
uniform vec3 palette[${MAX_COLOURS}];
uniform int colours;
uniform float dither;
uniform float outline;
uniform float redmean;
uniform float exposure;
uniform float warmth;
uniform float redPull;
uniform float cameraNear;
uniform float cameraFar;
varying vec2 vUv;

// Khronos PBR Neutral tone map, the renderer's own, so the palette sees the same image the game shows.
vec3 neutral(vec3 color) {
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

vec3 toSrgb(vec3 c) {
	return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float linearDepth(vec2 uv) {
	float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
	return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - z * (cameraFar - cameraNear));
}

// 4x4 Bayer matrix, as thresholds in -0.5..0.5.
float bayer(vec2 p) {
	int x = int(mod(p.x, 4.0));
	int y = int(mod(p.y, 4.0));
	int i = x + y * 4;
	float m[16];
	m[0] = 0.0; m[1] = 8.0; m[2] = 2.0; m[3] = 10.0;
	m[4] = 12.0; m[5] = 4.0; m[6] = 14.0; m[7] = 6.0;
	m[8] = 3.0; m[9] = 11.0; m[10] = 1.0; m[11] = 9.0;
	m[12] = 15.0; m[13] = 7.0; m[14] = 13.0; m[15] = 5.0;
	for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0 - 0.5;
	return 0.0;
}

void main() {
	vec3 lin = texture2D(tColor, vUv).rgb * exposure;
	lin *= vec3(1.0 + warmth, 1.0 + warmth * 0.4, 1.0 - warmth);
	vec3 c = toSrgb(clamp(neutral(lin), 0.0, 1.0));
	if (redPull > 0.0 && c.r > c.g && c.g > c.b) {
		// Where green sits in the red-to-blue span: about 0.4 for the sash, 0.6 for the ochre body.
		float h = (c.g - c.b) / max(c.r - c.b, 1e-4);
		c.g = c.b + (c.g - c.b) * (1.0 - redPull * smoothstep(0.52, 0.38, h));
	}
	// Ordered dither: nudge by the Bayer threshold, about one palette step, before snapping.
	c += bayer(gl_FragCoord.xy) * dither * 0.12;
	vec3 best = palette[0];
	float bestD = 1e9;
	for (int k = 0; k < ${MAX_COLOURS}; k++) {
		if (k >= colours) break;
		vec3 d = c - palette[k];
		float dd;
		if (redmean > 0.5) {
			// Redmean weighs red and blue by how red the pair is, so the translucent ancestor's
			// sash stays rust against its ochre body instead of both snapping to gold.
			float rm = 0.5 * (c.r + palette[k].r);
			dd = (2.0 + rm) * d.r * d.r + 4.0 * d.g * d.g + (3.0 - rm) * d.b * d.b;
		} else {
			d *= vec3(0.30, 0.59, 0.11);
			dd = dot(d, d);
		}
		if (dd < bestD) { bestD = dd; best = palette[k]; }
	}
	if (outline > 0.5) {
		vec2 px = 1.0 / resolution;
		float here = linearDepth(vUv);
		float far = max(max(linearDepth(vUv + vec2(px.x, 0.0)), linearDepth(vUv - vec2(px.x, 0.0))), max(linearDepth(vUv + vec2(0.0, px.y)), linearDepth(vUv - vec2(0.0, px.y))));
		// Only the nearer side of a depth step draws the line, so each edge is one pixel thick.
		if (far - here > 0.06 * here) best = palette[0];
	}
	gl_FragColor = vec4(best, 1.0);
}
`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLIT = /* glsl */ `
uniform sampler2D tPixels;
varying vec2 vUv;
void main() {
	gl_FragColor = texture2D(tPixels, vUv);
}
`;

/**
 * The painted pixel look as a post-process: render the scene into a small target,
 * quantize it there (palette, dither, outline), then scale it up to the
 * canvas with nearest-neighbour sampling. Two full-screen passes at low res
 * and one blit, so the cost is mostly the smaller scene render.
 */
export class PixelLook {
	settings: PixelLookSettings;
	private readonly scene: WebGLRenderTarget;
	private readonly pixels: WebGLRenderTarget;
	private readonly quantize: ShaderMaterial;
	private readonly blit: ShaderMaterial;
	private readonly quad: Mesh;
	private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private readonly size = new Vector2();

	constructor(
		private readonly renderer: WebGLRenderer,
		settings: PixelLookSettings = LOOKS.painted,
	) {
		this.settings = settings;
		const target = () => new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter });
		this.scene = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter, type: HalfFloatType, depthTexture: new DepthTexture(1, 1, UnsignedIntType) });
		this.pixels = target();
		this.quantize = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: QUANTIZE,
			uniforms: {
				tColor: { value: this.scene.texture },
				tDepth: { value: this.scene.depthTexture },
				resolution: { value: new Vector2() },
				palette: { value: Array.from({ length: MAX_COLOURS }, () => new Color()) },
				colours: { value: 0 },
				dither: { value: 0 },
				outline: { value: 0 },
				redmean: { value: 0 },
				exposure: { value: 1 },
				warmth: { value: 0 },
				redPull: { value: 0 },
				cameraNear: { value: 0.1 },
				cameraFar: { value: 200 },
			},
			depthTest: false,
			depthWrite: false,
		});
		this.blit = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: BLIT, uniforms: { tPixels: { value: this.pixels.texture } }, depthTest: false, depthWrite: false });
		this.quad = new Mesh(new PlaneGeometry(2, 2), this.quantize);
		this.quad.frustumCulled = false;
	}

	/**
	 * Compile `scene`'s materials as this look renders them, and the quantize
	 * pass, ahead of the first capture, in parallel where the browser supports
	 * it. Programs are created at once against the right targets; only the wait
	 * is async.
	 */
	compile(scene: Scene, camera: Camera): Promise<unknown> {
		const r = this.renderer;
		const target = r.getRenderTarget();
		r.setRenderTarget(this.scene);
		const sceneReady = r.compileAsync(scene, camera);
		this.quad.material = this.quantize;
		r.setRenderTarget(this.pixels);
		const quadReady = r.compileAsync(this.quad, this.ortho);
		r.setRenderTarget(target);
		return Promise.all([sceneReady, quadReady]);
	}

	/** Render `scene` from `camera` through the look, to the canvas. */
	render(scene: Scene, camera: Camera): void {
		const r = this.renderer;
		r.getSize(this.size);
		const w = this.settings.width;
		const target = r.getRenderTarget();
		this.paint(scene, camera, w, Math.max(1, Math.round((w * this.size.y) / Math.max(1, this.size.x))));
		this.quad.material = this.blit;
		r.setRenderTarget(target);
		r.render(this.quad, this.ortho);
	}

	/** Render `scene` from `camera` through the look at `width` x `height` and read the pixels back, top row first. */
	capture(scene: Scene, camera: Camera, width: number, height: number): ImageData {
		const r = this.renderer;
		const target = r.getRenderTarget();
		this.paint(scene, camera, width, height);
		const raw = new Uint8Array(width * height * 4);
		r.readRenderTargetPixels(this.pixels, 0, 0, width, height, raw);
		r.setRenderTarget(target);
		// GL rows run bottom-up.
		const out = new ImageData(width, height);
		const row = width * 4;
		for (let y = 0; y < height; y++) out.data.set(raw.subarray((height - 1 - y) * row, (height - y) * row), y * row);
		return out;
	}

	/** The scene render and the quantize pass, into `this.pixels` at `w` x `h`. */
	private paint(scene: Scene, camera: Camera, w: number, h: number): void {
		const r = this.renderer;
		const s = this.settings;
		if (this.scene.width !== w || this.scene.height !== h) {
			this.scene.setSize(w, h);
			this.pixels.setSize(w, h);
		}
		const u = this.quantize.uniforms;
		const colours = PALETTES[s.palette];
		// Palette colours are sRGB hex, compared against the sRGB image; read the raw channel values.
		colours.forEach((hex, i) => (u.palette!.value[i] as Color).setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255));
		u.colours!.value = Math.min(MAX_COLOURS, colours.length);
		u.dither!.value = s.dither;
		u.outline!.value = s.outline ? 1 : 0;
		u.redmean!.value = s.redmean ? 1 : 0;
		u.exposure!.value = s.exposure * r.toneMappingExposure;
		u.warmth!.value = s.warmth;
		u.redPull!.value = s.redPull;
		(u.resolution!.value as Vector2).set(w, h);
		const cam = camera as Camera & { near?: number; far?: number };
		u.cameraNear!.value = cam.near ?? 0.1;
		u.cameraFar!.value = cam.far ?? 200;

		r.setRenderTarget(this.scene);
		r.render(scene, camera);
		this.quad.material = this.quantize;
		r.setRenderTarget(this.pixels);
		r.render(this.quad, this.ortho);
	}

	dispose(): void {
		this.scene.depthTexture?.dispose();
		this.scene.dispose();
		this.pixels.dispose();
		this.quantize.dispose();
		this.blit.dispose();
		this.quad.geometry.dispose();
	}
}
