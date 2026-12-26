import type { Mood } from './atmosphere';

export type MoodName = 'village' | 'deepForest' | 'ruinedBridge';

/** The light and air of each stretch of the way out. Shade leans violet and teal, light leans gold. */
export const MOODS: Record<MoodName, Mood> = {
	village: {
		sun: { azimuth: -1.0, elevation: 0.66 },
		ramp: [0x2c4c7c, 0x4a6f9c, 0xa3a49c, 0xffd296, 0xfff0c0],
		gain: 1.25,
		veil: 0x361e58,
		gobo: { scale: 5.5, cover: 0.33, soft: 0.12, drift: 0.35 },
		mist: { color: 0x7a5a90, high: 0xf4b884, amount: 0, height: 1.6, far: 0.12, edge: 1 },
		shaft: { color: 0xffc070, strength: 0.07 },
		deep: { low: 0x55387a, high: 0xf6ae70, tree: 0x46305e },
		grade: { saturation: 0.86, contrast: 1.12, vignette: 0.3 },
		glow: 0.7,
	},
	deepForest: {
		sun: { azimuth: -2.25, elevation: 0.85 },
		ramp: [0x16324a, 0x234e5c, 0x47776a, 0xc4cc7c, 0xfff0a8],
		gain: 1.15,
		veil: 0x0c1c26,
		gobo: { scale: 2.4, cover: 0.585, soft: 0.11, drift: 0.14 },
		mist: { color: 0x24504f, high: 0x86ac90, amount: 0.26, height: 1.3, far: 0.3, edge: 1 },
		shaft: { color: 0xf2e48c, strength: 0.4 },
		deep: { low: 0x0e2a32, high: 0x629684, tree: 0x0c2028 },
		grade: { saturation: 0.76, contrast: 1.18, vignette: 0.5 },
		glow: 1,
	},
	ruinedBridge: {
		sun: { azimuth: 2.5, elevation: 0.8 },
		ramp: [0x171a3e, 0x27325e, 0x43587f, 0x7f9db4, 0xc4dcdc],
		gain: 0.95,
		veil: 0x0c0c24,
		gobo: { scale: 3.4, cover: 0.52, soft: 0.14, drift: 0.3 },
		mist: { color: 0x2b3a66, high: 0x8da6bc, amount: 0.42, height: 1.3, far: 0.4, edge: 1 },
		shaft: { color: 0xa8c8e0, strength: 0.08 },
		deep: { low: 0x141a3c, high: 0x7f9ab6, tree: 0x12172e },
		grade: { saturation: 0.66, contrast: 1.15, vignette: 0.55 },
		glow: 1.3,
	},
};
