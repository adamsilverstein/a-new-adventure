import { type Hour, hourFor, type HourName, HOURS, isHour } from '@art/look/hours';
import type { GameContext } from '@core/context';
import type { RoomId } from '@core/types';

/** The hour and weather this heir lives in (#804): theirs for life, and the same after a reload. */
export function hourOf({ kingdom, options }: Pick<GameContext, 'kingdom' | 'options'>): HourName {
	const { seed, generation } = kingdom.get();
	return isHour(options?.hour) ? options.hour : hourFor(seed, generation);
}

/** Whether lamps burn behind the village's windows. */
export const isNight = (ctx: Pick<GameContext, 'kingdom' | 'options'>): boolean => !!(HOURS[hourOf(ctx)] as Hour).lamps;

/** A guardian's room keeps most of its own mood: how far it goes along with the hour. */
const LEANS: Partial<Record<RoomId, number>> = { 'guardian-glade': 0.75, 'ruined-bridge': 0.75 };
export const leanOf = (room: RoomId): number => LEANS[room] ?? 1;
