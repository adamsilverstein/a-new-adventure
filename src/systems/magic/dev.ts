import type { GameContext } from '@core/context';
import { ConeGeometry, Group, Mesh, MeshStandardMaterial } from 'three';

const THORN = new MeshStandardMaterial({ color: 0x3f5a22, roughness: 0.9 });
const cone = new ConeGeometry(0.18, 0.7, 6);

// TODO: remove once world/ builds forest brambles (#53, #61) and the e2e can use a real one.
/**
 * Test fixture: a bramble breakable in the current room, for e2e and
 * screenshots until world/ builds the forest's `bramble` props (#53). Debug
 * action only; nothing in play calls it.
 */
export function spawnDevBramble(ctx: GameContext, x: number, z: number): string {
	const roomId = ctx.entities.currentRoomId ?? '';
	const id = `${roomId}:dev-bramble-${Math.round(x * 10)}-${Math.round(z * 10)}`;
	const obj = new Group();
	obj.name = `breakable:${id}`;
	obj.position.set(x, 0, z);
	for (let i = 0; i < 7; i++) {
		const a = (i / 7) * Math.PI * 2;
		const thorn = new Mesh(cone, THORN);
		thorn.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
		thorn.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
		obj.add(thorn);
	}
	ctx.scene.add(obj);
	const remove = () => {
		ctx.scene.remove(obj);
		off();
		unregister();
	};
	const off = ctx.bus.on('room:exited', remove);
	const unregister = ctx.entities.damageables.add({
		id,
		team: 'neutral',
		kind: 'breakable',
		subkind: 'bramble',
		roomId,
		radius: 0.5,
		maxHealth: 1,
		health: 1,
		position: () => ({ x, y: 0.4, z }),
		onDeath: remove,
	});
	return id;
}
