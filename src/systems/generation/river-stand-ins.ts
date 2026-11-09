import type { RoomId } from '@core/types';
import type { RoomDef, RoomStateDef } from '../world/rooms';

const state = (label: string, extra: Partial<RoomStateDef> = {}): RoomStateDef => ({ label, blocks: [], props: [], spawns: [], ...extra });
const tell = (kind: NonNullable<RoomStateDef['tell']>['kind']) => ({ tell: { kind, label: `tell.${kind}` } });

/**
 * The real rooms, with stand-in states on the river stubs until W2-01 to W2-03 author
 * them: each river room gets reeds (chance), high water (`flood`) and silt after it;
 * the bridge chain gets mended and fallen, and bridge-foot its garden and cairn.
 * A test fixture: the game never imports it.
 */
export function withRiverStandIns(rooms: Record<RoomId, RoomDef>): Record<RoomId, RoomDef> {
	const out = { ...rooms };
	for (const room of Object.values(rooms).filter((r) => r.area === 'river')) {
		const states: Record<string, RoomStateDef> = { base: room.states.base };
		if (room.id === 'ruined-bridge') {
			states.mended = state('mended', { ...tell('mended'), deeds: ['spared', 'paid'] });
			states.fallen = state('fallen', { ...tell('collapsed-floor'), deeds: ['slain'], from: ['base', 'mended'] });
		} else if (room.id === 'bridge-foot') {
			states.garden = state('garden', { ...tell('mended'), deeds: ['spared', 'paid'] });
			states.cairn = state('cairn', { ...tell('collapsed-floor'), deeds: ['slain'], from: ['base', 'garden'] });
		} else {
			states.reeds = state('reeds', { ...tell('overgrown'), deeds: ['visited', 'time', 'fought'] });
			states.high = state('high water', { ...tell('flooded'), deeds: ['flood'], from: ['base', 'reeds'] });
			states.silt = state('silt', { ...tell('silted'), deeds: ['flood'], from: ['high'] });
		}
		out[room.id] = { ...room, states: states as RoomDef['states'] };
	}
	return out;
}
