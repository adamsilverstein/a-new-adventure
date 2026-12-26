/**
 * What waits for the one polite live region (#586). Written straight over each other, two lines in a
 * frame left only the second to read, and a hit's hearts could take a lesson's place before it was spoken.
 */

/**
 * `lesson` says what to do: next in turn, and never dropped for another line. `health` is only worth
 * hearing if it is current: a newer one takes the waiting one's place. `line` is everything else.
 */
export type SpokenKind = 'lesson' | 'health' | 'line';

/** About 180 words a minute, a screen reader's unhurried pace. */
const CHARACTERS_A_SECOND = 15;
const LESSON_SECONDS = 2;
/** Other lines only need to be heard as separate changes. Longer, and a few in a row would hold up what the heir must act on. */
const LINE_SECONDS = 1;
/** An ordinary line still waiting after this long is about something past. The newest hearts never are. */
const STALE_SECONDS = 6;
const RANK: Record<SpokenKind, number> = { lesson: 0, health: 1, line: 2 };

interface Waiting {
	text: string;
	kind: SpokenKind;
	waited: number;
}

/** How long a line keeps the region to itself. */
export function holdSeconds(text: string, kind: SpokenKind): number {
	return kind === 'lesson' ? Math.max(LESSON_SECONDS, text.length / CHARACTERS_A_SECOND) : LINE_SECONDS;
}

export class SpokenLines {
	private waiting: Waiting[] = [];
	private kind: SpokenKind = 'line';
	private left = 0;
	/** Emptied on the last update for this line, so the same sentence twice is read twice. */
	private next: Waiting | null = null;

	constructor(private readonly write: (text: string) => void) {}

	say(text: string, kind: SpokenKind = 'line'): void {
		if (kind === 'health') this.waiting = this.waiting.filter((w) => w.kind !== 'health');
		this.waiting.push({ text, kind, waited: 0 });
	}

	/** Say this at once, and forget what was waiting: the heir fell, and none of it matters now. */
	now(text: string): void {
		this.waiting = [];
		this.next = null;
		this.left = 0;
		this.say(text);
	}

	/** The heir did what the lesson says, so stop teaching it and give its place to what comes next. */
	learned(): void {
		this.waiting = this.waiting.filter((w) => w.kind !== 'lesson');
		if (this.next?.kind === 'lesson') this.next = null;
		if (this.kind === 'lesson') this.left = 0;
	}

	/** Once a frame, in real seconds: a screen reader goes on speaking under the pause menu. */
	update(realDt: number): void {
		this.left = Math.max(0, this.left - realDt);
		if (this.next) {
			this.write(this.next.text);
			this.kind = this.next.kind;
			this.left = holdSeconds(this.next.text, this.kind);
			this.next = null;
			return;
		}
		for (const w of this.waiting) w.waited += realDt;
		this.waiting = this.waiting.filter((w) => w.kind !== 'line' || w.waited < STALE_SECONDS);
		if (this.left > 0 || !this.waiting.length) return;
		// First come, first served within a kind: reduce keeps the earliest of equals.
		const next = this.waiting.reduce((a, b) => (RANK[b.kind] < RANK[a.kind] ? b : a));
		this.waiting.splice(this.waiting.indexOf(next), 1);
		this.next = next;
		this.write('');
	}
}
