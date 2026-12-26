/**
 * The painted set-piece look (D41, option A), after the Defender of the Crown
 * look-dev spike (#171). core/setpiece.ts loads this on demand, so it stays out
 * of the first-load bundle.
 */
export { LOOKS, PixelLook, type PixelLookSettings } from './pixel-look';
export { createBustPainter, type BustPainter } from './bust';
export { buildPortrait, type PortraitFraming, type PortraitStage } from './portrait';
export { buildHearth, type HearthPeople, type HearthStage } from './hearth';
export { CHEST_64, ocs, PAINTED_64, PALETTES, type LookPalette } from './palettes';
export { createSetPiecePainter, type SetPiecePainter } from './setpiece';
