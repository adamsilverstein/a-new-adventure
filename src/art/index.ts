/**
 * src/art: the shared procedural art library (see README.md). Import from
 * here (`@art/index`) or from a module directly (`@art/palette`).
 */
export { PALETTE, PALETTE_SAFE, paletteColour, type PaletteKey } from './palette';
export { gradient, material, materials, vertexColourMaterial, type MaterialOptions } from './materials';
export { applyLighting, createLights, LIGHT_NAMES, LIGHTING, type LightingArea, type LightingPreset } from './lighting';
export { RIM, withRim } from './rim';
export { buildHeir, type HeirClip, type HeirModel } from './heir/build';
export { atAge, lookFor } from './heir/look';
export { bodyFor, FAMILY, LOOK_PARAMS, type Body, type LookParam } from './heir/body';
export { CLIP_NAMES, GAITS } from './heir/clips';
export { BONES, type BoneName } from './heir/rig';
export { buildShield, strapToArm } from './shield';
export { kit } from './kit/index';
export { cutFrames, dashLines, groundFrames, heavyFrames, MARKS, STROKE_ORDER, strokeMaterial, thrustFrames, WARNING_ORDER, type MarkKind } from './strokes';
