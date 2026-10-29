import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameContext, GameSystem } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { RoomId, Vec3 } from '@core/types';
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { ROOMS, START_ROOM, type DoorDef, type PropDef, type RoomDef, type RoomStateDef } from './rooms';

/**
 * world/ (#4): builds the current room from data, owns doors, room
 * transitions, breakable props and chests. STUB: plain greybox boxes.
 */
export function createWorldSystem(): GameSystem {
	let ctx: GameContext;
	let room: RoomDef | null = null;
	let roomGroup: Group | null = null;
	let colliders: RAPIER.Collider[] = [];
	let unregister: (() => void)[] = [];
	/** Door the heir must step away from before it can trigger again. */
	let disarmedDoor: string | null = null;

	const mat = {
		floor: new MeshStandardMaterial({ color: 0x8a8070 }),
		wall: new MeshStandardMaterial({ color: 0x6a6378 }),
		pot: new MeshStandardMaterial({ color: 0xc0794a }),
		crate: new MeshStandardMaterial({ color: 0x9c7a4c }),
		chest: new MeshStandardMaterial({ color: 0xd8b04a }),
		door: new MeshStandardMaterial({ color: 0x3b2f2a }),
		tell: new MeshStandardMaterial({ color: 0x4aa3d8, emissive: 0x113344 }),
		gap: new MeshStandardMaterial({ color: 0x111014 }),
	};

	function doorPosition(def: RoomDef, door: DoorDef): Vec3 {
		const hw = def.size.width / 2;
		const hd = def.size.depth / 2;
		switch (door.side) {
			case 'north':
				return { x: door.offset, y: 0, z: -hd };
			case 'south':
				return { x: door.offset, y: 0, z: hd };
			case 'east':
				return { x: hw, y: 0, z: door.offset };
			case 'west':
				return { x: -hw, y: 0, z: door.offset };
		}
	}

	/** Point just inside a door, where the heir arrives. */
	function arrivalPoint(def: RoomDef, door: DoorDef): Vec3 {
		const p = doorPosition(def, door);
		const inset = 1.5;
		if (door.side === 'north') p.z += inset;
		if (door.side === 'south') p.z -= inset;
		if (door.side === 'east') p.x -= inset;
		if (door.side === 'west') p.x += inset;
		return p;
	}

	function addBox(x: number, y: number, z: number, w: number, h: number, d: number, material: MeshStandardMaterial, solid: boolean): Mesh {
		const mesh = new Mesh(new BoxGeometry(w, h, d), material);
		mesh.position.set(x, y, z);
		mesh.castShadow = mesh.receiveShadow = true;
		roomGroup?.add(mesh);
		if (solid) {
			const { rapier, world } = ctx.physics;
			const desc = rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
				.setTranslation(x, y, z)
				.setCollisionGroups(groups(Layer.static, 0xffff));
			colliders.push(world.createCollider(desc));
		}
		return mesh;
	}

	function clearRoom(): void {
		for (const off of unregister) off();
		unregister = [];
		for (const c of colliders) ctx.physics.world.removeCollider(c, false);
		colliders = [];
		if (roomGroup) {
			ctx.scene.remove(roomGroup);
			roomGroup.traverse((o) => {
				if (o instanceof Mesh) o.geometry.dispose();
			});
		}
		roomGroup = null;
	}

	function buildProp(def: RoomDef, prop: PropDef, cleared: Set<string>): void {
		if (!roomGroup) return;
		const roomId = def.id;
		if (prop.kind === 'pot' || prop.kind === 'crate' || prop.kind === 'barrel' || prop.kind === 'cracked-wall') {
			if (cleared.has(prop.id)) return;
			const mesh =
				prop.kind === 'pot'
					? new Mesh(new CylinderGeometry(0.35, 0.28, 0.7, 10), mat.pot)
					: new Mesh(new BoxGeometry(prop.kind === 'cracked-wall' ? 3 : 0.8, prop.kind === 'cracked-wall' ? 3 : 0.8, 0.8), mat.crate);
			mesh.position.set(prop.x, prop.kind === 'cracked-wall' ? 1.5 : 0.4, prop.z);
			mesh.castShadow = true;
			roomGroup.add(mesh);
			const id = `${roomId}:${prop.id}`;
			unregister.push(
				ctx.entities.damageables.add({
					id,
					team: 'neutral',
					kind: 'breakable',
					subkind: prop.kind,
					roomId,
					radius: prop.kind === 'cracked-wall' ? 1.5 : 0.45,
					maxHealth: prop.kind === 'cracked-wall' ? 3 : 1,
					health: prop.kind === 'cracked-wall' ? 3 : 1,
					position: () => ({ x: prop.x, y: 0.4, z: prop.z }),
					onDeath: () => {
						mesh.removeFromParent();
						ctx.entities.damageables.remove(id);
						if (prop.kind === 'cracked-wall') {
							ctx.kingdom.room(roomId).cleared.push(prop.id);
							ctx.bus.emit('wall:broken', { id: prop.id, roomId, position: { x: prop.x, y: 0, z: prop.z } });
						}
					},
				}),
			);
			return;
		}
		if (prop.kind === 'chest' || prop.kind === 'hidden-chest' || prop.kind === 'inherited-chest') {
			const kind = prop.kind === 'inherited-chest' ? 'inherited' : prop.kind === 'hidden-chest' ? 'hidden' : 'normal';
			const isOpen = () =>
				kind === 'inherited' ? ctx.kingdom.get().inheritedChest.opened : ctx.kingdom.room(roomId).cleared.includes(prop.id);
			const mesh = addBox(prop.x, 0.35, prop.z, 1, 0.7, 0.7, mat.chest, false);
			const id = `${roomId}:${prop.id}`;
			unregister.push(
				ctx.entities.interactables.add({
					id,
					roomId,
					radius: 1.4,
					prompt: 'prompt.open',
					position: () => ({ x: prop.x, y: 0, z: prop.z }),
					enabled: () => !isOpen(),
					interact: () => {
						if (isOpen()) return;
						if (kind !== 'inherited') ctx.kingdom.room(roomId).cleared.push(prop.id);
						mesh.scale.y = 0.4;
						ctx.bus.emit('chest:opened', { chestId: prop.id, kind, roomId, position: { x: prop.x, y: 0, z: prop.z } });
					},
				}),
			);
			if (isOpen()) mesh.scale.y = 0.4;
			return;
		}
		// house and bank: greybox markers only. loot/ registers the bank interactable from the room data.
		if (prop.kind === 'bank') addBox(prop.x, 0.5, prop.z, 1.2, 1, 1.2, mat.chest, false);
	}

	function buildRoom(def: RoomDef, state: RoomStateDef): void {
		roomGroup = new Group();
		roomGroup.name = `room:${def.id}`;
		const { width, depth } = def.size;
		const floor = new Mesh(new PlaneGeometry(width, depth), mat.floor);
		floor.rotation.x = -Math.PI / 2;
		floor.receiveShadow = true;
		roomGroup.add(floor);
		const { rapier, world } = ctx.physics;
		colliders.push(
			world.createCollider(
				rapier.ColliderDesc.cuboid(width / 2, 0.5, depth / 2)
					.setTranslation(0, -0.5, 0)
					.setCollisionGroups(groups(Layer.static, 0xffff)),
			),
		);

		// Low boundary walls (cutaway height); doors are markers in the wall for now.
		const t = 0.5;
		const h = 1.2;
		addBox(0, h / 2, -depth / 2 - t / 2, width + 2 * t, h, t, mat.wall, true);
		addBox(0, h / 2, depth / 2 + t / 2, width + 2 * t, h, t, mat.wall, true);
		addBox(-width / 2 - t / 2, h / 2, 0, t, h, depth, mat.wall, true);
		addBox(width / 2 + t / 2, h / 2, 0, t, h, depth, mat.wall, true);

		for (const door of def.doors) {
			const p = doorPosition(def, door);
			addBox(p.x, 1.25, p.z, door.side === 'north' || door.side === 'south' ? 2 : 0.7, 2.5, door.side === 'north' || door.side === 'south' ? 0.7 : 2, mat.door, false);
			const target = ROOMS[door.to];
			const targetState = target ? ctx.kingdom.room(door.to).stateId : 'base';
			if (target && targetState !== 'base' && target.states[targetState]?.tell) {
				addBox(p.x, 2.8, p.z, 0.6, 0.6, 0.6, mat.tell, false).name = `tell:${door.id}`;
			}
		}

		for (const block of state.blocks) {
			if (block.kind === 'gap') addBox(block.x, -0.01, block.z, block.w, 0.02, block.d, mat.gap, false);
			else if (block.kind === 'water') addBox(block.x, 0.02, block.z, block.w, 0.05, block.d, mat.tell, false);
			else {
				const bh = block.h ?? (block.kind === 'wall' ? 3 : 0.6);
				addBox(block.x, bh / 2, block.z, block.w, bh, block.d, mat.wall, true);
			}
		}

		const cleared = new Set(ctx.kingdom.room(def.id).cleared);
		for (const prop of state.props) buildProp(def, prop, cleared);
		ctx.scene.add(roomGroup);
	}

	function enterRoom(roomId: RoomId, viaDoor: string | null): void {
		const def = ROOMS[roomId];
		if (!def) throw new Error(`Unknown room ${roomId}`);
		const fromRoomId = room?.id ?? null;
		if (room) ctx.bus.emit('room:exited', { roomId: room.id });
		clearRoom();
		const record = ctx.kingdom.room(roomId);
		const state = def.states[record.stateId] ?? def.states.base;
		room = def;
		buildRoom(def, state);
		record.visited = true;
		ctx.entities.currentRoomId = roomId;
		if (!ctx.run.roomsVisited.includes(roomId)) ctx.run.roomsVisited.push(roomId);
		const door = viaDoor ? def.doors.find((d) => d.id === viaDoor) : undefined;
		disarmedDoor = door?.id ?? null;
		const spawn = door ? arrivalPoint(def, door) : { x: def.spawn.x, y: 0, z: def.spawn.z };
		ctx.bus.emit('room:entered', { roomId, stateId: record.stateId, fromRoomId, doorId: viaDoor, spawn });
		ctx.kingdom.save();
	}

	return {
		id: 'world',
		init(c) {
			ctx = c;
			c.bus.on('run:started', () => enterRoom(c.options.room ?? START_ROOM, null));
			c.debug.action('enterRoom', ((id: string, door?: string) => enterRoom(id, door ?? null)) as never);
			c.debug.expose('roomState', () => (room ? c.kingdom.room(room.id).stateId : null));
		},
		update() {
			const player = ctx.entities.player;
			if (!room || !player) return;
			for (const door of room.doors) {
				const p = doorPosition(room, door);
				const near = Math.hypot(player.position.x - p.x, player.position.z - p.z) < 1.2;
				if (!near) {
					if (disarmedDoor === door.id) disarmedDoor = null;
					continue;
				}
				const state = room.states[ctx.kingdom.room(room.id).stateId] ?? room.states.base;
				if (disarmedDoor === door.id || state.blockedDoors?.includes(door.id)) continue;
				ctx.bus.emit('door:opened', { doorId: door.id, roomId: room.id, to: door.to });
				enterRoom(door.to, door.toDoor);
				return;
			}
		},
		dispose() {
			clearRoom();
		},
	};
}
