/**
 * Creature models for the first load. Each returns plain geometry built once and shared by every
 * body of its kind, so never dispose it; the owning system adds the materials, outline and tells.
 */
export { casterModel, CASTER_ORB, type CasterModel } from './caster';
export { critterModel, type CritterModel } from './critter';
export { type Inked, KEELBACK, type KeelbackModel, keelbackModel } from './keelback';
export { HIP, rusherModel, type RusherModel } from './rusher';
export { hull } from './shapes';
export { stolenCape, type StolenCape } from './stolen-cape';
export { DEER, type DeerModel, fawnModel, type Limb, stagModel } from './stag';
