/** The one line an heir hears as a closed tab comes back to them (#830). */
export const RESUMED_STRINGS = {
	'story.resumed': 'Back in the {room}, with {hearts}.',
};

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const PART = ['', 'a quarter', 'a half', 'three quarters'];

/** Hearts as the line says them, to the nearest quarter: "one heart and a half", "half a heart". Never none, since the heir stands. */
export function heartsInWords(hearts: number): string {
	const quarters = Math.max(1, Math.round(hearts * 4));
	const whole = Math.floor(quarters / 4);
	const part = quarters % 4;
	if (whole === 0) return part === 2 ? 'half a heart' : `${PART[part]} of a heart`;
	return `${COUNT[whole] ?? whole} heart${whole === 1 ? '' : 's'}${part ? ` and ${PART[part]}` : ''}`;
}
