import type { Object3D, Vector3 } from 'three';
import type { RoomId, Team, Vec2, Vec3 } from './types';

/** The heir, as other systems see it. Set by player/. */
export interface PlayerHandle {
	object: Object3D;
	/** Live world position (the object's position). Read-only for other systems. */
	position: Vector3;
	/** Unit facing direction on the XZ plane. */
	facing: Vector3;
	velocity: Vector3;
	dashing: boolean;
	/** Movement and attacks are ignored while false (dead, in a cutscene, in the intro). */
	controllable: boolean;
	/** Dashes ready now and the most the heir can hold, for hud/. Absent on a handle that doesn't track them. */
	dashCharges?: { left: number; max: number };
	/** A blow is carrying the heir, so no door takes them unless they dash at it. */
	thrown?: boolean;
	/** Metres the heir is drawn above the floor they stand on, or below it: down on a river bed, up on a wave. */
	lift?: number;
	/** Written by camera/: a guardian may stand in front of some of the heir, so player/ shows their outline through it. */
	behindFigure?: boolean;
	/** Choose again how a fallen heir lies, for whoever has moved them. */
	lieDown?(): void;
	/** How far into their stride a running heir is, 0 to 1 (#640), for the camera and the grass. */
	stride?: number;
	/** Teleport, e.g. on room entry or new heir. Resets velocity and physics body. */
	teleport(to: Vec3): void;
	/** Shove, e.g. knockback from combat/. */
	applyImpulse(impulse: Vec3): void;
}

/** Anything combat/ can hit: the heir, enemies, pots, crates, cracked walls. */
export interface Damageable {
	id: string;
	team: Team;
	/** Coarse type: decides which event combat/ emits on hit and death. */
	kind: 'player' | 'enemy' | 'breakable';
	/** Fine type for loot tables, fx and telemetry: `pot`, `crate`, `rusher`, `caster`, `cracked-wall`. */
	subkind: string;
	roomId: RoomId;
	position(): Vec3;
	radius: number;
	/** The ring now drawn where its blow will land, when that isn't round itself: world/ keeps the grass off it. */
	aim?(): { x: number; z: number; r: number } | null;
	/** Whether its red ring is out now, for a blow on its way: world/ turns its mark at the edge of the screen red (#651), hud/ thins what hides it (#769). */
	windingUp?(): boolean;
	/** Whether an enemy is up and about, not standing idle where it was left. Without it, it counts as awake: hud/ hides the "Cut" cap for it. */
	awake?(): boolean;
	maxHealth: number;
	/** Current health. combat/ writes this. */
	health: number;
	/** Asked by combat/ when a blow reaches it: true and it has got out of the way, so nothing lands. */
	evades?(hit: HitInfo): boolean;
	/** Asked by combat/ before health is reduced: how much of the hit gets through its armour. Without it, all of it. */
	soak?(hit: HitInfo): number;
	/** Called by combat/ after health is reduced. Owner applies knockback, flash, etc. An enemy the hit didn't stagger or shove answers 'shrugged'. */
	onHit?(hit: HitInfo): 'shrugged' | void;
	/** Called by combat/ when health reaches 0. Owner removes visuals and unregisters. */
	onDeath?(hit: HitInfo): void;
}

export interface HitInfo {
	/** The heir's attack out of a dash, the one that breaks armour. */
	dashStrike?: true;
	attackerId: string;
	amount: number;
	direction: Vec3;
	knockback: number;
	position: Vec3;
}

/** Things the heir can use with the interact action: chests, doors, the bank, relics. */
export interface Interactable {
	id: string;
	roomId: RoomId;
	position(): Vec3;
	radius: number;
	/** Short string-table key for a prompt, e.g. `prompt.open`. */
	prompt: string;
	/** The prompt says how things stand, not what Use does: a screen reader hears it as it is, not after "Press E to". */
	readonly statement?: boolean;
	/** Fills the `{tokens}` in the prompt's line. */
	promptParams?: Record<string, string | number>;
	/** Show the prompt's verb beside the key cap, for things a stranger wouldn't guess (the bank). Wordless otherwise. */
	labelled?: boolean;
	/** Whether it can be used right now. */
	enabled(): boolean;
	/** Whether only the enemies here keep it from being used: hud/ shows its prompt dimmed, so it doesn't look broken. */
	waits?(): boolean;
	interact(): void;
}

/** Small keyed registry with add/remove returning an unregister function. */
export class Registry<T extends { id: string }> {
	private items = new Map<string, T>();

	add(item: T): () => void {
		this.items.set(item.id, item);
		return () => {
			if (this.items.get(item.id) === item) this.items.delete(item.id);
		};
	}

	remove(id: string): void {
		this.items.delete(id);
	}

	get(id: string): T | undefined {
		return this.items.get(id);
	}

	all(): T[] {
		return [...this.items.values()];
	}

	clear(): void {
		this.items.clear();
	}

	get size(): number {
		return this.items.size;
	}
}

/** A framing asked of the follow camera. It never turns, so the way the heir runs and aims stays true. */
export interface View {
	pitchDeg: number;
	/** Metres from the camera to what it looks at. It pulls out by itself to fit `beside`. */
	distance: number;
	/** The ground it looks at: `x` is added to the heir's, `z` is the room's. */
	lead: number;
	z: number;
	/** What has to be in the picture with the heir: where it stands, how tall it is, and half its width. */
	beside: { x: number; z: number; height: number; half: number } | null;
	/** The furthest the heir may be from the middle of the picture on the side away from `beside`, as a share of half its width, so that they see where they are running to. */
	ahead?: number;
}

/** Shared registry of live entities. The only cross-system handles besides events. */
export class Entities {
	player: PlayerHandle | null = null;
	/** Room the heir is in. Written by world/ on room:entered. */
	currentRoomId: RoomId | null = null;
	/** How high the ground is drawn at a spot where it isn't level, below 0: the bed of a river that has run out. Everything still stands on y 0. */
	ground: ((x: number, z: number) => number) | null = null;
	/** Where something left at a spot will lie once that river is back: on the bank, if it was on the bed. */
	washed: ((at: { x: number; z: number }) => { x: number; z: number }) | null = null;
	/** What the follow camera frames beside the heir, and how, while something bigger than a fight goes on. camera/ eases to it, and back once it is null. */
	view: View | null = null;
	/** How a room with something great to see is framed instead of the usual way, from the first frame in it. Play goes on in it as in any other: `view` goes first. Written by world/. */
	outlook: View | null = null;
	/** Spots where somebody is about to land, and others worth seeing, such as the eyes before that and whoever shoots. The picture moves aside if the HUD or its edge would hide one; under reduced motion only for `land`. Written by surprises/. */
	watch: { land: readonly Vec2[]; also: readonly Vec2[] } | null = null;
	/** Something in this room has noticed the heir, or a shot is still in the air. Written by enemies/ each step. */
	foesAwake = false;
	/** Something is more pressing than getting about: nothing can be used, no prompt shows, and the heir never hits their stride. Any system may set it. */
	hurried = false;
	/** Whether a spot in that room has dry floor: not water, a hole or a plank that broke. Written by world/. */
	dry: ((x: number, z: number) => boolean) | null = null;
	/** The circles on the ground that say where a guardian's next blow lands, while they show; a strip is a row of them. Written by guardian/; hud/ keeps its lines off them. */
	warnings: (() => { x: number; z: number; r: number }[]) | null = null;
	/** Where a step from one spot to another ends for a thrown heir: short of any open door they aren't dashing at. Written by world/. */
	stopAtDoors: ((from: Vec2, to: Vec2) => Vec2) | null = null;
	readonly damageables = new Registry<Damageable>();
	readonly interactables = new Registry<Interactable>();

	/** An enemy in the heir's room is up and about. */
	foeUp(): boolean {
		return this.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === this.currentRoomId && d.health > 0 && (d.awake?.() ?? true));
	}
}

/**
 * Per-run, non-persistent state. Reset by core on run:started.
 * Writers: loot/ owns `pouch`; world/ owns `roomsVisited`; combat/ owns hearts.
 */
export interface RunState {
	runId: string;
	startedAt: number;
	/** Unbanked coins the heir carries. */
	pouch: number;
	hearts: number;
	maxHearts: number;
	roomsVisited: RoomId[];
	/** Number of runs started this browser session (telemetry: did run 2 start?). */
	runsThisSession: number;
}

export function newRunState(runsThisSession = 0, now = 0): RunState {
	return {
		runId: `run-${Date.now().toString(36)}-${runsThisSession}`,
		startedAt: now,
		pouch: 0,
		hearts: 3,
		maxHearts: 3,
		roomsVisited: [],
		runsThisSession,
	};
}
