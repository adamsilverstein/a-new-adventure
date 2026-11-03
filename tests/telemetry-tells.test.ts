import { describe, expect, it } from 'vitest';
import { doorTellSpot, doorCentre, tellIconAnchor } from '../src/systems/telemetry/tells';
import { doorPosition, inward } from '../src/systems/world/geometry';
import { ROOMS } from '../src/systems/world/rooms';
import * as worldTells from '../src/systems/world/tells';

type Anchors = (side: string) => { icon: { x: number; z: number } };
// world/'s tellAnchors arrives with #94; until it merges this side of the parity check is skipped.
const tellAnchors = (worldTells as Record<string, unknown>).tellAnchors as Anchors | undefined;

const doors = Object.values(ROOMS).flatMap((room) => room.doors.map((door) => [`${room.id}.${door.id}`, room, door] as const));

// Systems can't import each other, so telemetry/ mirrors world/'s door geometry; this keeps the copies honest.
describe('telemetry tell positions match world/', () => {
	it.each(doors)('%s: door centre', (_, room, door) => {
		const p = doorPosition(room, door);
		expect(doorCentre(room, door)).toEqual({ x: p.x, z: p.z });
	});

	it.each(doors)('%s: icon in the door-local frame world/ builds it in', (_, room, door) => {
		const p = doorPosition(room, door);
		const n = inward(door.side);
		const a = tellIconAnchor(door.side);
		// Same transform as tests/door-tells.test.ts's anchor() (#94).
		expect(doorTellSpot(room, door)).toEqual({ x: p.x + n.x * a.z + n.z * a.x, z: p.z + n.z * a.z - n.x * a.x });
		// The icon floats inside the room, never on the wall line.
		expect(Math.hypot(doorTellSpot(room, door).x - p.x, doorTellSpot(room, door).z - p.z)).toBeGreaterThan(0.8);
	});

	it.runIf(tellAnchors)('uses world/tells.ts tellAnchors for every side', () => {
		for (const side of ['north', 'south', 'east', 'west'] as const) {
			const { icon } = tellAnchors!(side);
			expect(tellIconAnchor(side)).toEqual({ x: icon.x, z: icon.z });
		}
	});
});
