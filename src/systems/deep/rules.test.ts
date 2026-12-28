import { describe, expect, it } from 'vitest';
import { OVERHANG } from '@art/kit/living/shore';
import { ROOMS } from '../world/rooms';
import { DEEP, deepAt, DEEPS, EYES, startFor } from './rules';

describe('something under the jetty (#779)', () => {
	it('opens its eyes once it is there, and shuts them before it goes', () => {
		expect(deepAt(0)!.shown).toBe(0);
		expect(deepAt(0.6)!.eyes).toBe(0);
		expect(deepAt(DEEP.lasts / 2)).toMatchObject({ shown: 1, eyes: 1 });
		const shut = deepAt(DEEP.lasts - 0.69)!;
		expect(shut.eyes).toBe(0);
		expect(shut.shown).toBeGreaterThan(0.95);
		expect(deepAt(DEEP.lasts)).toBeNull();
	});

	it('keeps both eyes and their glow over water, wherever the heir stands and whatever state the room is in', () => {
		let swims = 0;
		for (const [roomId, { size, glow }] of Object.entries(DEEPS)) {
			const room = ROOMS[roomId]!;
			for (const [stateId, state] of Object.entries(room.states)) {
				// Boards hide it for a moment; the drawn bank hangs a little way over deep water.
				const water = state!.blocks.filter((b) => ['gap', 'water', 'plank'].includes(b.kind));
				const wet = (x: number, z: number) => {
					const over = water.filter((b) => Math.abs(z - b.z) <= b.d / 2 + 0.01 && Math.abs(x - b.x) <= b.w / 2);
					const inside = (at: number) => water.some((b) => Math.abs(z - b.z) <= b.d / 2 + 0.01 && Math.abs(at - b.x) <= b.w / 2 + 0.01);
					return over.length > 0 && inside(x - OVERHANG) && inside(x + OVERHANG);
				};
				for (let x = -room.size.width / 2; x <= room.size.width / 2; x += 0.5) {
					for (let z = -room.size.depth / 2; z <= room.size.depth / 2; z += 0.5) {
						const start = startFor(roomId, state!.blocks, x, z);
						if (!start) continue;
						swims++;
						const reach = Math.max(glow, (EYES.r * size) / 2);
						for (let gone = 0; gone <= DEEP.goes; gone += 0.3) {
							const at = start.z - gone - (EYES.ahead * size) / 2;
							for (const side of [-1, 1]) {
								const eye = start.x + (side * EYES.out * size) / 2;
								expect(wet(eye - reach, at) && wet(eye + reach, at), `${roomId} ${stateId}, heir at ${x}, ${z}, eye at ${eye}, ${at}`).toBe(true);
							}
						}
					}
				}
			}
		}
		expect(swims).toBeGreaterThan(1000);
	});

	it('comes by the channel nearest the heir, and to nobody far from the water', () => {
		const at = (roomId: string, x: number, z = 0) => startFor(roomId, ROOMS[roomId]!.states.base.blocks, x, z)?.x ?? null;
		expect(at('stepping-stones', -9)).toBe(-4.5);
		expect(at('stepping-stones', 1.5)).toBe(0);
		expect(at('stepping-stones', 9)).toBe(4.5);
		expect(at('ferry-landing', 0)).toBe(7.05);
		expect(at('ferry-landing', -6)).toBeNull();
		expect(startFor('village', [], 0, 0)).toBeNull();
	});
});
