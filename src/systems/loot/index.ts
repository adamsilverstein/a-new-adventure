import type { GameContext, GameSystem } from '@core/context';
import type { Relic } from '@core/kingdom';
import type { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { RoomId, Vec3 } from '@core/types';
import { ROOMS, type PropDef } from '../world/rooms';
import { CoinField, type SpawnOptions } from './coins';
import { addRelic, clampToRoom, spillAmount, splitValue } from './rules';
import {
	BANK_RADIUS,
	BANK_STREAM_MAX,
	CHEST_LOOT,
	DEFAULT_BREAKABLE_LOOT,
	DEFAULT_ENEMY_LOOT,
	ENEMY_LOOT,
	MAGNET,
	RELIC_RECOVER_RADIUS,
	SPILL,
} from './tuning';
import { BankFx, FloatText, PouchSack, RelicMarker } from './visuals';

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
	let roomId: RoomId | null = null;
	let bankSpot: Vec3 | null = null;
	let offBank: (() => void) | null = null;
	const markers = new Map<string, RelicMarker>();
	const offs: (() => void)[] = [];

	const heirCentre = (): Vec3 | null => {
		const p = ctx.entities.player?.position;
		return p ? { x: p.x, y: p.y + MAGNET.bodyHeight, z: p.z } : null;
	};

	function drop(sourceId: string, value: number, position: Vec3, opts?: SpawnOptions): string | null {
		const amount = Math.floor(value);
		if (amount <= 0) return null;
		const dropId = `drop-${++dropSeq}`;
		coins.spawn(dropId, position, splitValue(amount), opts);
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
		if (amount <= 0) return;
		ctx.run.pouch = 0;
		ctx.kingdom.update((s) => (s.bank += amount));
		ctx.kingdom.save();
		ctx.bus.emit('loot:banked', { amount, bankTotal: ctx.kingdom.get().bank });
		const from = heirCentre();
		const to = bankSpot ?? from;
		if (from && to) {
			bankFx.stream(from, { x: to.x, y: 0.9, z: to.z }, Math.min(amount, BANK_STREAM_MAX));
			floats.show(t('loot.banked', { amount }), { x: to.x, y: 2, z: to.z }, true);
		}
		ctx.bus.emit('fx:rumble', { strong: 0.15, weak: 0.5, durationMs: 220 });
	}

	function registerBank(id: RoomId, stateId: string): void {
		const room = ROOMS[id];
		const state = room?.states[stateId] ?? room?.states.base;
		const spot = state?.props.find((p) => p.kind === 'bank');
		if (!spot) return;
		bankSpot = { x: spot.x, y: 0, z: spot.z };
		const position = { ...bankSpot };
		offBank = ctx.entities.interactables.add({
			id: `${id}:bank`,
			roomId: id,
			radius: BANK_RADIUS,
			prompt: 'prompt.bank',
			position: () => position,
			enabled: () => ctx.run.pouch > 0,
			interact: bank,
		});
	}

	function showRelic(relic: Relic): void {
		const marker = new RelicMarker(relic);
		markers.set(relic.id, marker);
		ctx.scene.add(marker.object);
	}

	function clearRoom(): void {
		coins.clear();
		bankFx.clear();
		floats.clear();
		for (const marker of markers.values()) marker.dispose();
		markers.clear();
		offBank?.();
		offBank = null;
		bankSpot = null;
	}

	function dropRelic(position: Vec3, deathRoom: RoomId): void {
		// Coins still loose (a spill mid-settle, an unswept fountain) are unbanked loot too.
		const coinsCarried = ctx.run.pouch + coins.drain();
		if (coinsCarried <= 0) return;
		ctx.run.pouch = 0;
		const room = ROOMS[deathRoom];
		const at = room ? clampToRoom(position, room.size) : { x: position.x, y: 0, z: position.z };
		const save = ctx.kingdom.get();
		let relicId = `relic-${save.generation}`;
		for (let n = 2; save.relics.some((r) => r.id === relicId); n++) relicId = `relic-${save.generation}-${n}`;
		const relic: Relic = { id: relicId, roomId: deathRoom, position: at, coins: coinsCarried, generation: save.generation, heirName: save.heir.name };
		let lost: Relic[] = [];
		ctx.kingdom.update((s) => (lost = addRelic(s.relics, relic)));
		for (const old of lost) {
			markers.get(old.id)?.dispose();
			markers.delete(old.id);
		}
		ctx.kingdom.save();
		ctx.bus.emit('relic:dropped', { relicId, roomId: deathRoom, position: at, coins: coinsCarried });
		if (deathRoom === roomId) showRelic(relic);
	}

	function recoverRelic(marker: RelicMarker): void {
		const { relic } = marker;
		ctx.kingdom.update((s) => (s.relics = s.relics.filter((r) => r.id !== relic.id)));
		ctx.kingdom.save();
		marker.dispose();
		markers.delete(relic.id);
		ctx.bus.emit('relic:recovered', { relicId: relic.id, roomId: relic.roomId, coins: relic.coins, fromGeneration: relic.generation });
		// The pouch bursts open: its coins still have to be carried home.
		drop(relic.id, relic.coins, { x: relic.position.x, y: 0.8, z: relic.position.z }, { speedScale: 0.8 });
		floats.show(t('relic.recovered', { coins: relic.coins, heir: relic.heirName }), { x: relic.position.x, y: 2.2, z: relic.position.z }, true);
	}

	function checkRelics(): void {
		const heir = ctx.entities.player;
		if (!heir || !heir.controllable || markers.size === 0) return;
		const generation = ctx.kingdom.get().generation;
		for (const marker of [...markers.values()]) {
			const { relic } = marker;
			// Only a later heir can take it: the one who fell is lying beside it.
			if (relic.generation >= generation) continue;
			if (Math.hypot(heir.position.x - relic.position.x, heir.position.z - relic.position.z) <= RELIC_RECOVER_RADIUS) recoverRelic(marker);
		}
	}

	return {
		id: 'loot',
		init(c) {
			ctx = c;
			rng = c.rng.fork('loot');
			registerStrings({
				'loot.banked': '+{amount} banked',
				'relic.name': '{heir} fell here',
				'relic.coins': '{coins} coins',
				'relic.recovered': '+{coins} from {heir}',
			});
			coins = new CoinField(c, rng, picked);
			sack = new PouchSack();
			bankFx = new BankFx();
			floats = new FloatText(c.overlay);
			c.scene.add(coins.group, sack.object, bankFx.object);

			offs.push(
				// The lodestone widens the magnet.
				c.bus.on('magic:changed', ({ mods }) => (coins.magnetScale = mods.magnetRadius)),
				c.bus.on('breakable:smashed', ({ id, kind, roomId: room, position, direction }) => {
					const prop = findProp(room, id.slice(room.length + 1));
					drop(id, prop?.loot ?? (kind === 'cracked-wall' ? 0 : DEFAULT_BREAKABLE_LOOT), position, { direction });
				}),
				c.bus.on('chest:opened', ({ chestId, kind, roomId: room, position }) => {
					// Inherited, shrine and stash chests hold items, not coins.
					if (kind !== 'normal' && kind !== 'hidden') return;
					const prop = findProp(room, chestId);
					// Out of the lid and towards the camera, so the fountain reads.
					drop(`${room}:${chestId}`, prop?.loot ?? CHEST_LOOT[kind], { x: position.x, y: 0.9, z: position.z }, { direction: { x: 0, y: 0, z: 1 } });
				}),
				c.bus.on('enemy:died', ({ id, kind, position }) => drop(id, ENEMY_LOOT[kind] ?? DEFAULT_ENEMY_LOOT, position)),
				c.bus.on('player:damaged', ({ hearts, position }) => {
					// A lethal hit leaves the whole pouch to the relic instead.
					if (hearts <= 0) return;
					const n = spillAmount(ctx.run.pouch);
					if (n <= 0) return;
					ctx.run.pouch -= n;
					drop('pouch', n, heirCentre() ?? position, { settle: SPILL.settle, speedScale: SPILL.speedScale });
				}),
				c.bus.on('player:died', ({ position, roomId: room }) => {
					const feet = ctx.entities.player?.position;
					dropRelic(feet ? { x: feet.x, y: 0, z: feet.z } : position, room || roomId || '');
				}),
				c.bus.on('room:entered', ({ roomId: id, stateId }) => {
					clearRoom();
					roomId = id;
					registerBank(id, stateId);
					for (const relic of ctx.kingdom.get().relics) if (relic.roomId === id) showRelic(relic);
				}),
				c.bus.on('room:exited', () => {
					// Walking out of a fountain shouldn't throw coins away: sweep what's left into the pouch.
					const heir = ctx.entities.player;
					const left = heir?.controllable ? coins.drain() : 0;
					if (left > 0) picked('room-exit', left, heirCentre()!);
					clearRoom();
					roomId = null;
				}),
				c.bus.on('kingdom:reset', () => clearRoom()),
			);

			c.debug.action('bank', bank as never);
			c.debug.action('dropLoot', ((value: number, x?: number, z?: number) => {
				const p = ctx.entities.player?.position;
				return drop('debug', value, { x: x ?? p?.x ?? 0, y: 0.8, z: z ?? p?.z ?? 0 });
			}) as never);
			c.debug.expose('loot', () => ({
				coins: coins.count,
				looseValue: coins.value,
				relics: [...markers.keys()],
				bankSpot,
				banking: bankFx.busy,
			}));
		},
		update(dt) {
			coins.update(dt, ctx.entities.player);
			checkRelics();
		},
		frame(_alpha, realDt) {
			const heir = ctx.entities.player;
			coins.frame(realDt);
			sack.frame(realDt, heir, ctx.run.pouch);
			bankFx.frame(realDt);
			for (const marker of markers.values()) {
				const near = !!heir && Math.hypot(heir.position.x - marker.relic.position.x, heir.position.z - marker.relic.position.z) < 6;
				marker.frame(realDt, near);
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
