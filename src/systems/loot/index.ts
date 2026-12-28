import { resumePoint } from '../world/rooms/resume';
import type { GameContext, GameSystem } from '@core/context';
import { isAdded } from '@core/danger';
import type { GameEvents } from '@core/events';
import { lyingRelics, type Relic } from '@core/kingdom';
import type { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { RoomId, Vec3 } from '@core/types';
import { gaveTheirs, gift, give, nextProject, projectStep, VILLAGE_PROJECTS } from '@core/village';
import { GIVE_SPOTS, PATH_POSTS, ROOMS, START_ROOM, type PropDef } from '../world/rooms';
import { CoinField, type SpawnOptions, type Stretch } from './coins';
import { addRelic, canSpend, clampToRoom, overThrown, relicFromCarried, relicPayout, spillAmount, splitValue, uniqueRelicId, type Carried } from './rules';
import {
	BANK_RADIUS,
	BANK_STREAM_MAX,
	GIVE_RADIUS,
	CHEST_LOOT,
	DEFAULT_BREAKABLE_LOOT,
	MAGNET,
	RELIC_RECOVER_RADIUS,
	SPILL,
	enemyLoot,
} from './tuning';
import { BankFx, FLIGHT_S, FloatText, PouchSack, RelicMarker } from './visuals';

/** Prop by id in any state of a room: ids are unique across states, so a smashed id maps back whatever the state. */
function findProp(roomId: RoomId, propId: string): PropDef | undefined {
	const room = ROOMS[roomId];
	if (!room) return undefined;
	for (const state of Object.values(room.states)) {
		const prop = state.props.find((p) => p.id === propId);
		if (prop) return prop;
	}
	return undefined;
}

/** loot/'s slice of the kingdom save. */
interface LootSlice {
	/** The pouch as of the last step, so any checkpoint save carries it. */
	carried: Carried | null;
	/** Relics left by a reload rather than a death: the same heir may pick these up. */
	left: string[];
}

const newSlice = (): LootSlice => ({ carried: null, left: [] });

/**
 * loot/ (#6): coins sprayed from breakables, chests and enemies, magnet-pulled
 * into the carried pouch (`ctx.run.pouch`), banked at the family house, and
 * left as a relic where an heir falls for the next heir to recover.
 */
export function createLootSystem(): GameSystem {
	let ctx: GameContext;
	let rng: Rng;
	let coins: CoinField;
	let sack: PouchSack;
	let bankFx: BankFx;
	let floats: FloatText;
	let dropSeq = 0;
	/** The heir has fallen: the death veil is up, and a relic's label would show through it (#407 L8). */
	let heirDown = false;
	/** Where this heir fell and the pile they left, until the next one sets out. */
	let fallen: { generation: number; position: Vec3; roomId: RoomId; relicId: string | null } | null = null;
	let roomId: RoomId | null = null;
	let bankSpot: Vec3 | null = null;
	/** The ancestor's letter is being read: nothing is said beside it, and no savings are taken while their sign is hidden (#726). */
	let letterUp = false;
	let offBank: (() => void) | null = null;
	let offGive: (() => void) | null = null;
	let slice: LootSlice;
	/** A closed tab's pouch, waiting in `slice.carried` for the run to go on (#830). */
	let kept = false;
	/** `HeirMods.relicBonus` as of the last `magic:changed`. */
	let relicBonus = 1;
	/** Every `pouch:spend` requestId that paid this session, so a repeat can't pay twice. */
	const paid = new Set<string>();
	let debugSpends = 0;
	const markers = new Map<string, RelicMarker>();
	const offs: (() => void)[] = [];

	/** A river bed that lies bare for now, and which coins on it are the river's own (#717). */
	let river: { bed: Stretch; gold: readonly string[] } | null = null;

	const heirCentre = (): Vec3 | null => {
		const p = ctx.entities.player?.position;
		return p ? { x: p.x, y: p.y + MAGNET.bodyHeight, z: p.z } : null;
	};

	/** A fight with a guardian is on. */
	let bossFight = false;
	/** The line over the heir about coins knocked out. */
	let spillLine: HTMLElement | null = null;

	function drop(sourceId: string, value: number, position: Vec3, opts?: SpawnOptions): string | null {
		const amount = Math.floor(value);
		if (amount <= 0) return null;
		const dropId = `drop-${++dropSeq}`;
		coins.spawn(dropId, position, splitValue(amount), { ...opts, river: river?.gold.includes(sourceId) });
		ctx.bus.emit('loot:dropped', { dropId, position, value: amount, sourceId });
		return dropId;
	}

	function picked(dropId: string, value: number, position: Vec3): void {
		ctx.run.pouch += value;
		sack.bump();
		ctx.bus.emit('loot:picked', { dropId, value, pouch: ctx.run.pouch, position });
	}

	function bank(): void {
		const amount = ctx.run.pouch;
		if (amount <= 0) {
			// Always usable, so the box always says what it is for (#211); an empty pouch gets an answer, not silence.
			if (bankSpot) floats.show(t('loot.bankEmpty'), { x: bankSpot.x, y: 2, z: bankSpot.z }, false);
			return;
		}
		ctx.run.pouch = 0;
		slice.carried = null;
		ctx.kingdom.update((s) => (s.bank += amount));
		ctx.kingdom.save();
		ctx.bus.emit('loot:banked', { amount, bankTotal: ctx.kingdom.get().bank });
		const from = heirCentre();
		const to = bankSpot ?? from;
		if (from && to) {
			bankFx.stream(from, { x: to.x, y: 0.9, z: to.z }, Math.min(amount, BANK_STREAM_MAX));
			// Beside the ancestor's letter the coins' flight and the count say it without words (#726).
			if (!letterUp) floats.show(t('loot.banked', { amount }), { x: to.x, y: 2, z: to.z }, true);
		}
		ctx.bus.emit('fx:rumble', { strong: 0.15, weak: 0.5, durationMs: 220 });
	}

	/** One press gives the family's banked coins to what stands unfinished in the village (#700). */
	function giveToVillage(): void {
		const project = nextProject(ctx.kingdom.get().given ?? 0)?.id;
		if (!project || !bankSpot) return;
		const spot = GIVE_SPOTS[project];
		let amount = 0;
		ctx.kingdom.update((s) => (amount = give(s)));
		if (amount <= 0) return;
		ctx.kingdom.save();
		// Out of the bank, where they were kept, up to the roof or the next lamp.
		const post = PATH_POSTS[Math.min(projectStep(ctx.kingdom.get().given ?? 0, 'lamps'), PATH_POSTS.length - 1)]!;
		const to = project === 'house' ? { x: spot.x, y: 2.6, z: spot.z - 0.8 } : { x: post.x, y: 1.2, z: post.z };
		const landMs = bankFx.stream({ x: bankSpot.x, y: 0.9, z: bankSpot.z }, to, Math.min(amount, BANK_STREAM_MAX));
		ctx.bus.emit('village:given', { amount, given: ctx.kingdom.get().given ?? 0, firstMs: FLIGHT_S * 1000, landMs });
		ctx.bus.emit('fx:rumble', { strong: 0.15, weak: 0.5, durationMs: 220 });
	}

	/** Whether the heir can reach something else to use. Giving waits for it: the chest every heir opens first stands beside the house's sign. */
	function besideAnother(): boolean {
		const heir = ctx.entities.player?.position;
		return !!heir && ctx.entities.interactables.all().some((i) => {
			if (i.id.includes(':give-')) return false;
			const at = i.position();
			return Math.hypot(at.x - heir.x, at.z - heir.z) <= i.radius && i.enabled();
		});
	}

	/** Everything carried goes home with an heir who stays there for good (#589), loose coins too. */
	function bankAll(): void {
		ctx.run.pouch += coins.drain();
		if (ctx.run.pouch > 0) bank();
	}

	function registerBank(id: RoomId, stateId: string): void {
		const room = ROOMS[id];
		const state = room?.states[stateId] ?? room?.states.base;
		const spot = state?.props.find((p) => p.kind === 'bank');
		if (!spot) return;
		bankSpot = { x: spot.x, y: 0, z: spot.z };
		const position = { ...bankSpot };
		// One spot for each thing to give to.
		const offs = id !== START_ROOM ? [] : VILLAGE_PROJECTS.map(({ id: project }) => {
			const at = { ...GIVE_SPOTS[project], y: 0 };
			return ctx.entities.interactables.add({
				id: `${id}:give-${project}`,
				roomId: id,
				radius: GIVE_RADIUS,
				/** The coins it takes; with nothing banked, what is wanted; once this heir's project is done, whose turn it is. */
				get prompt() {
					const save = ctx.kingdom.get();
					if (gaveTheirs(save)) return 'prompt.give.next';
					return `prompt.give.${project}${save.bank > 0 ? '' : '.none'}`;
				},
				get statement() {
					const save = ctx.kingdom.get();
					return gaveTheirs(save) || save.bank <= 0;
				},
				get promptParams() {
					return { coins: gift(ctx.kingdom.get()) };
				},
				labelled: true,
				position: () => at,
				enabled: () => nextProject(ctx.kingdom.get().given ?? 0)?.id === project && !letterUp && !besideAnother(),
				interact: giveToVillage,
			});
		});
		offGive = () => offs.forEach((off) => off());
		offBank = ctx.entities.interactables.add({
			id: `${id}:bank`,
			roomId: id,
			radius: BANK_RADIUS,
			prompt: 'prompt.bank',
			labelled: true,
			position: () => position,
			enabled: () => true,
			interact: bank,
		});
	}

	function showRelic(relic: Relic): void {
		const marker = new RelicMarker(relic, slice.left.includes(relic.id));
		markers.set(relic.id, marker);
		ctx.scene.add(marker.object);
	}

	/** A pile for every relic on this room's ground that has none yet. The one an enemy carries has none (#638). */
	function showRelics(): void {
		for (const relic of lyingRelics(ctx.kingdom.get())) if (relic.roomId === roomId && !markers.has(relic.id)) showRelic(relic);
	}

	function clearRoom(): void {
		coins.clear();
		bankFx.clear();
		floats.clear();
		for (const marker of markers.values()) marker.dispose();
		markers.clear();
		offBank?.();
		offBank = null;
		offGive?.();
		offGive = null;
		bankSpot = null;
	}

	function dropRelic(position: Vec3, deathRoom: RoomId): void {
		// Coins still loose (a spill mid-settle, an unswept fountain) are unbanked loot too.
		const coinsCarried = ctx.run.pouch + coins.drain();
		if (coinsCarried <= 0) {
			// The killer may have given up what it held.
			showRelics();
			return;
		}
		ctx.run.pouch = 0;
		// The death relic replaces the reload one: the checkpoint save below must not hold both.
		slice.carried = null;
		const room = ROOMS[deathRoom];
		const fell = room ? clampToRoom(position, room.size) : { x: position.x, y: 0, z: position.z };
		// On a river bed that's bare for now, the marker stands by them, and the river leaves it where the next heir can reach it.
		const { ground, washed } = ctx.entities;
		const at = washed ? { ...washed(fell), y: 0 } : fell;
		const save = ctx.kingdom.get();
		const relicId = uniqueRelicId(save.relics, `relic-${save.generation}`);
		const relic: Relic = { id: relicId, roomId: deathRoom, position: at, coins: coinsCarried, generation: save.generation, heirName: save.heir.name };
		// generation/ has heard of the death first: a grudge from this very heir is their killer's, and it takes the coins too.
		ctx.kingdom.update((s) => {
			if (s.grudge?.generation === s.generation && s.grudge.relicId === null) s.grudge.relicId = relicId;
		});
		storeRelic(relic);
		if (fallen) fallen.relicId = relicId;
		ctx.kingdom.save();
		ctx.bus.emit('relic:dropped', { relicId, roomId: deathRoom, position: at, coins: coinsCarried });
		showRelics();
		if (washed) markers.get(relicId)?.object.position.set(fell.x, ground?.(fell.x, fell.z) ?? 0, fell.z);
	}

	/** An enemy that something in the air still slew after the heir fell: its coins go to their pile, as nobody is left to pick them up. */
	function addToFallen(value: number): void {
		const { position, roomId: room, relicId } = fallen!;
		const relic = ctx.kingdom.get().relics.find((r) => r.id === relicId);
		if (!relic) {
			ctx.run.pouch += value;
			dropRelic(position, room);
			return;
		}
		ctx.kingdom.update(() => void (relic.coins += value));
		ctx.kingdom.save();
		ctx.bus.emit('relic:dropped', { relicId: relic.id, roomId: relic.roomId, position: relic.position, coins: relic.coins });
		// Its label says how many.
		const old = markers.get(relic.id);
		if (!old) return;
		const at = old.object.position.clone();
		old.dispose();
		markers.delete(relic.id);
		showRelic(relic);
		markers.get(relic.id)!.object.position.copy(at);
	}

	function storeRelic(relic: Relic): void {
		let lost: Relic[] = [];
		ctx.kingdom.update((s) => (lost = addRelic(s.relics, relic, undefined, s.grudge?.relicId)));
		for (const old of lost) {
			markers.get(old.id)?.dispose();
			markers.delete(old.id);
			slice.left = slice.left.filter((id) => id !== old.id);
		}
	}

	/** Keep `slice.carried` current, so a reload or a crash after any save leaves the pouch behind. */
	function trackCarried(): void {
		// Gold on a bare river bed is nobody's until it is picked up: a reload leaves it to the river, as walking out does.
		if (kept) return;
		const total = ctx.run.pouch + coins.value - (river ? coins.riverValue(river.bed) : 0);
		const heir = ctx.entities.player;
		if (total <= 0) {
			slice.carried = null;
			return;
		}
		if (!heir || !roomId) return;
		const save = ctx.kingdom.get();
		const c = (slice.carried ??= { coins: 0, roomId, position: { x: 0, y: 0, z: 0 }, generation: 0, heirName: '' });
		c.coins = total;
		c.roomId = roomId;
		const at = ctx.entities.washed?.(heir.position) ?? heir.position;
		c.position.x = at.x;
		c.position.z = at.z;
		c.generation = save.generation;
		c.heirName = save.heir.name;
	}

	/** QA P5: a pouch carried through a reload becomes a relic where the heir last stood, for the same heir to pick up. */
	function leaveCarried(): void {
		const carried = slice.carried;
		const relic = relicFromCarried(carried, ctx.kingdom.get().relics, carried ? ROOMS[carried.roomId]?.size : undefined);
		slice.carried = null;
		if (!relic) return;
		slice.left.push(relic.id);
		storeRelic(relic);
		ctx.kingdom.save();
	}

	function onHide(): void {
		trackCarried();
		if (slice.carried) ctx.kingdom.save();
	}

	/**
	 * Answer a `pouch:spend` with exactly one of `pouch:spent` or `pouch:refused`, before the emit returns.
	 * All or nothing, from the pouch only. A repeat of a requestId that already paid is ignored; a refused one may retry.
	 */
	function spend({ requestId, coins, reason }: GameEvents['pouch:spend']): void {
		if (paid.has(requestId)) return;
		if (!canSpend(ctx.run.pouch, coins)) {
			ctx.bus.emit('pouch:refused', { requestId, coins, reason, pouch: ctx.run.pouch });
			return;
		}
		paid.add(requestId);
		ctx.run.pouch -= coins;
		// Before the answer, so a save in its handler can't leave the spent coins behind as a relic on reload.
		trackCarried();
		ctx.bus.emit('pouch:spent', { requestId, coins, reason, pouch: ctx.run.pouch });
	}

	/** `thief`: where the enemy that had its coins was beaten, when they don't burst out where it lay. */
	function recoverRelic(relic: Relic, thief?: Vec3): void {
		const from = thief ?? relic.position;
		// The ferryman's coin pays on where an heir fell, not on a reload's own pouch.
		const coins = slice.left.includes(relic.id) ? relic.coins : relicPayout(relic.coins, relicBonus);
		slice.left = slice.left.filter((id) => id !== relic.id);
		ctx.kingdom.update((s) => (s.relics = s.relics.filter((r) => r.id !== relic.id)));
		ctx.kingdom.save();
		markers.get(relic.id)?.dispose();
		markers.delete(relic.id);
		ctx.bus.emit('relic:recovered', { relicId: relic.id, roomId: relic.roomId, coins: relic.coins, fromGeneration: relic.generation });
		// The pouch bursts open: its coins still have to be carried home.
		drop(relic.id, coins, { x: from.x, y: 0.8, z: from.z }, { speedScale: 0.8 });
		const text = t('relic.recovered', { coins, heir: relic.heirName });
		const heir = ctx.entities.player?.position ?? null;
		if (thief) floats.show(text, overThrown(thief, heir ?? thief), true, 1.3, 1, heir);
		else floats.show(text, { x: from.x, y: 2.2, z: from.z }, true);
	}

	function checkRelics(): void {
		const heir = ctx.entities.player;
		if (!heir || !heir.controllable || markers.size === 0) return;
		const generation = ctx.kingdom.get().generation;
		for (const marker of [...markers.values()]) {
			const { relic } = marker;
			// Only a later heir can take it: the one who fell is lying beside it. A reload's relic is the same heir's own.
			if (relic.generation >= generation && !slice.left.includes(relic.id)) continue;
			if (Math.hypot(heir.position.x - relic.position.x, heir.position.z - relic.position.z) <= RELIC_RECOVER_RADIUS) recoverRelic(relic);
		}
	}

	return {
		id: 'loot',
		init(c) {
			ctx = c;
			rng = c.rng.fork('loot');
			registerStrings({
				'loot.banked': '+{amount} banked',
				'loot.bankEmpty': 'No coins to bank',
				'loot.spilled': 'Dropped {amount} coins - grab them!',
				'loot.spilled.one': 'Dropped 1 coin - grab it!',
				'relic.name': '{heir} fell here',
				'relic.left': '{heir} left this here',
				'relic.coins': '{coins} coins',
				'relic.recovered': '+{coins} from {heir}',
			});
			coins = new CoinField(c, rng, picked);
			sack = new PouchSack();
			bankFx = new BankFx();
			floats = new FloatText(c.overlay);
			c.scene.add(coins.group, sack.object, bankFx.object);
			// The pouch still counts during a cinematic; only the sack leaves the shot.
			c.bus.on('cinematic:started', () => void (sack.hidden = true));
			c.bus.on('cinematic:ended', () => void (sack.hidden = false));
			// A reset or new run mid-cinematic never sees its ended event; don't leave the sack hidden.
			c.bus.on('kingdom:reset', () => {
				sack.hidden = false;
				kept = false;
			});
			c.bus.on('run:astray', () => {
				c.run.pouch = 0;
				leaveCarried();
			});
			c.bus.on('run:started', ({ resumed }) => {
				// Should they start in the village after all, the pouch lies where they were.
				if (resumed) c.run.pouch = slice.carried?.coins ?? 0;
				else if (kept) leaveCarried();
				kept = false;
				sack.hidden = false;
				heirDown = false;
				fallen = null;
			});
			slice = c.kingdom.slice<LootSlice>('loot', newSlice);
			// Unless this heir comes back to where they were, pouch and all (#830).
			if (resumePoint(c)) kept = true;
			else leaveCarried();
			const onVisibility = () => document.visibilityState === 'hidden' && onHide();
			if (typeof window !== 'undefined') {
				window.addEventListener('pagehide', onHide);
				document.addEventListener('visibilitychange', onVisibility);
				offs.push(
					() => window.removeEventListener('pagehide', onHide),
					() => document.removeEventListener('visibilitychange', onVisibility),
				);
			}

			offs.push(
				// The lodestone widens the magnet; the ferryman's coin fattens recovered relics.
				c.bus.on('magic:changed', ({ mods }) => {
					coins.magnetScale = mods.magnetRadius;
					relicBonus = mods.relicBonus;
				}),
				c.bus.on('pouch:spend', spend),
				c.bus.on('loot:strew', ({ sourceId, piles, settle }) => {
					for (const { position, value, to } of piles) {
						// Laid down, not dropped: nothing to see or hear.
						if (!to) coins.spawn(`drop-${++dropSeq}`, position, splitValue(value), { speedScale: 0, settle, river: river?.gold.includes(sourceId) });
						else drop(sourceId, value, position, { to, settle });
					}
				}),
				c.bus.on('river:drained', ({ drained, bed, gold }) => void (river = drained && bed ? { bed, gold: gold ?? [] } : null)),
				c.bus.on('loot:wash', (stretch) => {
					coins.wash(stretch, ctx.entities.washed);
					// Before the next room's checkpoint is saved.
					trackCarried();
				}),
				c.bus.on('bank:request', bankAll),
				c.bus.on('doorstep:stage', ({ stage }) => void (letterUp = stage === 'letter')),
				c.bus.on('breakable:smashed', ({ id, kind, roomId: room, position, direction }) => {
					const prop = findProp(room, id.slice(room.length + 1));
					// surprises/ says what was in a runaway's chest, with `loot:give`.
					drop(id, prop?.loot ?? (kind === 'cracked-wall' || kind === 'runaway' ? 0 : DEFAULT_BREAKABLE_LOOT), position, { direction });
				}),
				c.bus.on('chest:opened', ({ chestId, kind, roomId: room, position }) => {
					// Inherited, shrine and stash chests hold items, not coins.
					if (kind !== 'normal' && kind !== 'hidden') return;
					const prop = findProp(room, chestId);
					// Out of the lid and towards the camera, so the fountain reads.
					drop(`${room}:${chestId}`, prop?.loot ?? CHEST_LOOT[kind], { x: position.x, y: 0.9, z: position.z }, { direction: { x: 0, y: 0, z: 1 } });
				}),
				c.bus.on('loot:give', ({ value, position, sourceId }) => {
					drop(sourceId, value, position);
					// Before the emit returns, so whoever gave them can save with the coins counted.
					trackCarried();
				}),
				c.bus.on('enemy:died', ({ id, kind, position }) => {
					const value = enemyLoot(kind, isAdded(id));
					if (value > 0 && fallen && fallen.generation === ctx.kingdom.get().generation) addToFallen(value);
					else drop(id, value, position);
				}),
				// The enemy that took an heir's cape gives back the coins with it (#638).
				c.bus.on('grudge:beaten', ({ relicId, position }) => {
					const relic = ctx.kingdom.get().relics.find((r) => r.id === relicId);
					if (relic) recoverRelic(relic, position);
				}),
				c.bus.on('guardian:fighting', ({ on }) => void (bossFight = on)),
				c.bus.on('player:damaged', ({ hearts, position, sourceId }) => {
					// A lethal hit leaves the whole pouch to the relic instead.
					if (hearts <= 0) return;
					const n = spillAmount(ctx.run.pouch);
					if (n <= 0) return;
					ctx.run.pouch -= n;
					const at = heirCentre() ?? position;
					drop('pouch', n, at, { settle: SPILL.settle, speedScale: SPILL.speedScale });
					// Say so, so a stranger knows the coins on the floor are theirs to pick back up (#215).
					// The river's wave throws them up beside the heir: no time to read, and nothing to look for.
					if (sourceId.startsWith('ebb:')) return;
					// In a fight the line lay over the next blow, so hud/ says it beside the pouch (#709).
					if (bossFight || ctx.entities.foeUp()) return;
					// One line at a time: a second hit's takes the place of the first's.
					floats.drop(spillLine);
					spillLine = floats.show(t(n === 1 ? 'loot.spilled.one' : 'loot.spilled', { amount: n }), { x: at.x, y: at.y + 1.2, z: at.z }, false, SPILL.cueSeconds);
				}),
				c.bus.on('player:died', ({ position, roomId: room }) => {
					heirDown = true;
					const feet = ctx.entities.player?.position;
					fallen = { generation: ctx.kingdom.get().generation, position: feet ? { x: feet.x, y: 0, z: feet.z } : position, roomId: room || roomId || '', relicId: null };
					dropRelic(fallen.position, fallen.roomId);
				}),
				c.bus.on('room:entered', ({ roomId: id, stateId, spawn }) => {
					clearRoom();
					roomId = id;
					registerBank(id, stateId);
					// The room-entry checkpoint save should already place a carried pouch here, at the arrival spot.
					if (slice.carried) {
						slice.carried.roomId = id;
						slice.carried.position = { x: spawn.x, y: 0, z: spawn.z };
					}
					// After enemies/, which ends a grudge nobody here can hold: its coins are a pile again.
					showRelics();
				}),
				c.bus.on('room:exited', () => {
					// Walking out of a fountain shouldn't throw coins away: sweep what's left into the pouch.
					const heir = ctx.entities.player;
					const left = heir?.controllable ? coins.drain() : 0;
					if (left > 0) picked('room-exit', left, heirCentre()!);
					clearRoom();
					roomId = null;
				}),
				c.bus.on('kingdom:reset', () => {
					clearRoom();
					// The old heir's pouch must not follow them into the new kingdom as a relic.
					ctx.run.pouch = 0;
					slice = c.kingdom.slice<LootSlice>('loot', newSlice);
					// A new kingdom starts with no items and may reuse request ids.
					relicBonus = 1;
					paid.clear();
				}),
			);

			c.debug.action('bank', bank as never);
			c.debug.action('give', giveToVillage as never);
			c.debug.action('dropLoot', ((value: number, x?: number, z?: number) => {
				const p = ctx.entities.player?.position;
				return drop('debug', value, { x: x ?? p?.x ?? 0, y: 0.8, z: z ?? p?.z ?? 0 });
			}) as never);
			c.debug.action('spend', ((coins: number, reason = 'debug') => {
				const requestId = `debug-${++debugSpends}`;
				let answer: string | null = null;
				const listeners = (['pouch:spent', 'pouch:refused'] as const).map((type) => c.bus.on(type, (e) => void (e.requestId === requestId && (answer = type))));
				c.bus.emit('pouch:spend', { requestId, coins, reason });
				for (const off of listeners) off();
				return answer;
			}) as never);
			c.debug.expose('loot', () => ({
				coins: coins.count,
				looseValue: coins.value,
				relics: [...markers.keys()],
				labelled: [...markers].filter(([, m]) => m.labelShown).map(([id]) => id),
				left: [...slice.left],
				carried: slice.carried && { ...slice.carried },
				bankSpot,
				banking: bankFx.busy,
			}));
		},
		update(dt) {
			coins.update(dt, ctx.entities.player);
			checkRelics();
			trackCarried();
		},
		frame(_alpha, realDt) {
			const heir = ctx.entities.player;
			coins.frame(realDt);
			sack.frame(realDt, heir, ctx.run.pouch);
			bankFx.frame(realDt);
			for (const marker of markers.values()) {
				const near = !!heir && !heirDown && Math.hypot(heir.position.x - marker.relic.position.x, heir.position.z - marker.relic.position.z) < 6;
				marker.frame(realDt, near, ctx.time.fall.on);
				if (near) marker.sizeLabel(ctx.camera, ctx.overlay.clientHeight, ctx.settings.get().textScale);
			}
			floats.frame(realDt, ctx.camera);
		},
		dispose() {
			for (const off of offs) off();
			clearRoom();
			coins.dispose();
			sack.dispose();
			bankFx.dispose();
			floats.dispose();
		},
	};
}
