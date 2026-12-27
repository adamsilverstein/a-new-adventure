import { withAir } from '../look/atmosphere';
import { BackSide, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { vertexColourMaterial } from '../materials';
import { child, fisherChild, millerChild } from './children';
import { seated } from './seated';
import { elder, ferryman, miller, shopkeeper, traveller, widow, woodcutter } from './grownups';

/** Every villager's model by role. Feet at y = 0, facing +z, metres. See ../README.md, "Villagers". */
const MODELS: Record<string, (second: boolean) => BufferGeometry> = {
	elder,
	child,
	shopkeeper,
	widow,
	woodcutter,
	ferryman,
	miller,
	traveller,
	'traveller-hurt': () => seated(villagerModel('traveller'), 0.84),
	'miller-child': millerChild,
	'fisher-child': fisherChild,
};

export const VILLAGER_ROLES = Object.keys(MODELS);

const built = new Map<string, BufferGeometry>();

/**
 * A role's model, built once and shared by everyone who wears it: never dispose it. `second` is
 * the other look of a role two people share (the woodcutters). Unknown roles get the elder's.
 */
export function villagerModel(role: string, second = false): BufferGeometry {
	const known = MODELS[role] ? role : 'elder';
	const key = known === 'woodcutter' && second ? 'woodcutter-2' : known;
	let geometry = built.get(key);
	if (!geometry) built.set(key, (geometry = MODELS[known]!(second)));
	return geometry;
}

let shared: MeshStandardMaterial | null = null;

/**
 * The one material every villager shares. Double-sided for open cloth and hat brims, but only back
 * faces cast shadows: with both, thin cloth speckles itself with its own shadow.
 */
export function villagerMaterial(): MeshStandardMaterial {
	if (!shared) {
		shared = withAir(vertexColourMaterial(false, true).clone(), 'figure');
		shared.name = 'art:villager';
		shared.shadowSide = BackSide;
	}
	return shared;
}
