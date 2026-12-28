import { materials } from '@art/materials';
import type { riverKit } from '@art/kit/river/index';
import { type Glow, LAMP } from '@art/look/air';
import type { KingdomSave } from '@core/kingdom';
import { BoxGeometry, type BufferAttribute, type BufferGeometry, Color, Group, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoomStateDef } from './rooms/types';

/** The room on the far bank, before the castle's gate. */
export const SEAL_ROOM = 'river-seal';
/** One for each heir who came this far, at most (#835). */
export const MOST = 8;

/** The generations whose heirs came to the river seal. Absent in saves from before it was kept. */
interface Came {
	heirs: number[];
}

/**
 * Who had come to the river seal by the time an older save was made: whoever settled with the troll, broke the seal or
 * fell beside it, and whoever is known to have been the first there. The living heir only counts if the seal is theirs.
 */
export function cameBefore({ generation, guardians, seals, history, rooms }: Pick<KingdomSave, 'generation' | 'guardians' | 'seals' | 'history' | 'rooms'>): number[] {
	const room = rooms[SEAL_ROOM];
	if (!room?.visited) return [];
	const seal = seals[SEAL_ROOM]?.generation;
	const came = new Set([
		...(guardians.troll?.deeds ?? []).map((d) => d.generation),
		...history.filter((h) => h.roomId === SEAL_ROOM).map((h) => h.generation),
		...(room.firstVisitedIn === undefined ? [] : [room.firstVisitedIn]),
	].filter((g) => g < generation));
	if (seal) came.add(seal);
	return [...came].sort((a, b) => a - b);
}

/** Who has a lantern lit here. Call before the room counts as visited: an heir who is the first here finds none. */
export const lit = (save: KingdomSave): number[] => ((save.systems[LANTERNS] ??= { heirs: cameBefore(save) } satisfies Came) as Came).heirs;
const LANTERNS = 'seal-lanterns';

/** Where they stand, the first by the bridge and each pair nearer the gate: on the low stones and between them, clear of the seal and of the flood's channel. */
export function lanternSpots(state: RoomStateDef): { x: number; y: number; z: number }[] {
	const flooded = state.tell?.kind === 'flooded';
	return [flooded ? 5.75 : 4, 2.6, 1.2, -0.2].flatMap((z) => [-2, 2].map((x) => ({ x, y: state.blocks.find((b) => b.kind === 'rubble' && b.x === x && b.z === z)?.h ?? 0, z })));
}

/** Metres from their own lantern, or from the seal, at which the heir lights it: less than the way past it up the middle of the path. */
const NEAR = 2.5;
/** Seconds a flame takes to catch. */
const CATCH_S = 0.7;
/** As the seal breaks, seconds into its show: the flames sink, and flare up one after another towards the gate. */
const WAVE = { sink: 0.7, from: 1.5, gap: 0.28, flare: 0.5, settle: 1.6 } as const;
const LOW = 0.22;
const FLARE = 1.75;

/** How bright lantern `i` is, `s` seconds into the seal's breaking: 1 is as it always burns. */
export function flameAt(i: number, s: number): number {
	const mine = WAVE.from + Math.floor(i / 2) * 2 * WAVE.gap + (i % 2) * WAVE.gap;
	const ease = (k: number) => Math.min(1, Math.max(0, k)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, k)));
	if (s < mine) return 1 - (1 - LOW) * ease((s - WAVE.sink) / 0.5);
	if (s < mine + WAVE.flare) return LOW + (FLARE - LOW) * ease((s - mine) / WAVE.flare);
	return FLARE - (FLARE - 1) * ease((s - mine - WAVE.flare) / WAVE.settle);
}
/** By then they all burn as before. */
const WAVE_ENDS = WAVE.from + MOST * WAVE.gap + WAVE.flare + WAVE.settle;

const GLASS = new Color(0xffa040).multiplyScalar(1.9);
const GLASS_LIGHT = new MeshBasicMaterial({ vertexColors: true });
const UNLIT = new Color(0x1a1d2c);

export interface SealLanterns {
	group: Group;
	glows: Glow[];
	/** How bright each one burns, the heir's own last. */
	flames(): number[];
	/** Returns whether what gives light has changed. `heir`: where they stand, if they are free to walk. */
	animate(dt: number, heir: { x: number; z: number } | null, still: boolean): boolean;
	/** The seal is breaking. */
	break(): void;
}

/**
 * A lantern for every heir who came to the river seal, and one more for the heir now here, which lights as they walk
 * by it, or as they stand at the seal: the way in from the west passes few of them. `onLit` is called once, when it does. Only to look at, with no colliders.
 */
export function sealLanterns(kit: typeof riverKit, state: RoomStateDef, heirs: readonly number[], generation: number, onLit: () => void): SealLanterns {
	const before = Math.min(MOST - 1, heirs.filter((g) => g !== generation).length);
	const spots = lanternSpots(state).slice(0, before + 1);
	let own = heirs.includes(generation) ? 1 : 0;
	let caught = own === 1;
	const stone = state.props.find((p) => p.kind === 'seal-stone');
	const near = (heir: { x: number; z: number }, to: { x: number; z: number } | undefined) => !!to && Math.hypot(heir.x - to.x, heir.z - to.z) < NEAR;
	let breaking: number | null = null;
	const levels = spots.map((_, i) => (i < before ? 1 : own));

	const group = new Group();
	group.name = 'seal-lanterns';
	const bodies: BufferGeometry[] = [];
	const panes: BufferGeometry[] = [];
	spots.forEach(({ x, y, z }, i) => {
		const lantern = kit.pathLantern(i + 1);
		lantern.traverse((o) => o instanceof Mesh && bodies.push((o.geometry as BufferGeometry).clone().translate(x, y, z)) && o.geometry.dispose());
		panes.push(new BoxGeometry(0.22, 0.3, 0.22).translate(x, y + 0.36, z));
	});
	const iron = new Mesh(mergeGeometries(bodies), materials.vertex);
	iron.name = 'seal-lanterns:iron';
	iron.castShadow = iron.receiveShadow = true;
	const lights = mergeGeometries(panes);
	const each = lights.getAttribute('position').count / spots.length;
	lights.setAttribute('color', lights.getAttribute('normal').clone());
	const glass = new Mesh(lights, GLASS_LIGHT);
	glass.name = 'seal-lanterns:glass';
	for (const g of [...bodies, ...panes]) g.dispose();
	group.add(iron, glass);

	const glows: Glow[] = [];
	const shade = new Color();
	const paint = () => {
		const colour = lights.getAttribute('color') as BufferAttribute;
		levels.forEach((k, i) => {
			shade.copy(UNLIT).lerp(GLASS, Math.min(1, k)).multiplyScalar(Math.max(1, k));
			for (let v = i * each; v < (i + 1) * each; v++) colour.setXYZ(v, shade.r, shade.g, shade.b);
		});
		colour.needsUpdate = true;
		// The room's shader has eight lights in all: two lanterns on a side share one, between them.
		glows.length = 0;
		for (const [a, b] of [[0, 2], [1, 3], [4, 6], [5, 7]] as const) {
			const [one, two] = [levels[a] ?? 0, levels[b] ?? 0];
			if (one + two < 0.01) continue;
			const share = two / (one + two);
			const [from, to] = [spots[a]!, spots[b] ?? spots[a]!];
			const both = Math.min(one, two) / Math.max(one, two);
			glows.push({ x: from.x, y: 0.7, z: from.z + (to.z - from.z) * share, reach: 4.2 + 0.8 * both, color: LAMP, strength: 1.05 * Math.max(one, two) + 0.35 * Math.min(one, two), flame: true });
		}
	};
	paint();

	return {
		group,
		glows,
		flames: () => [...levels],
		animate(dt, heir, still) {
			if (!caught && (breaking !== null || (heir && (near(heir, spots[before]) || near(heir, stone))))) {
				caught = true;
				onLit();
			}
			if (breaking === null && (!caught || own === 1)) return false;
			if (caught) own = still ? 1 : Math.min(1, own + dt / CATCH_S);
			if (breaking !== null) breaking += dt;
			const s = breaking;
			levels.forEach((_, i) => {
				// The heir's own waits for the light to reach it, if they had not lit it yet.
				levels[i] = (i < before ? 1 : own) * (s === null || still ? 1 : flameAt(i, s));
			});
			if (s !== null && (still || s > WAVE_ENDS)) breaking = null;
			paint();
			return true;
		},
		break() {
			breaking = 0;
		},
	};
}
