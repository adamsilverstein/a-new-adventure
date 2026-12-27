/**
 * What waits for the one polite live region (#586). Written straight over each other, two lines in a
 * frame left only the second to read, and a hit's hearts could take a lesson's place before it was spoken.
 */

/**
 * In order of turn. `alarm` is a hit that leaves the heir near death: it cuts a lesson short, and the
 * lesson is said again after it. `lesson` says what to do, and is never dropped for another line.
 * `health` is only worth hearing if it is current: a newer one, alarm or not, takes the waiting one's
 * place. `news` is what the heir must not miss, such as a find or a guardian's fate: it waits as long
 * as it has to. `prompt` names what Interact would do here, so only the newest waits. `line` is the rest.
 */
export type SpokenKind = 'alarm' | 'lesson' | 'health' | 'news' | 'prompt' | 'line';

/** About 180 words a minute, a screen reader's unhurried pace. */
const CHARACTERS_A_SECOND = 15;
const LESSON_SECONDS = 2;
/** Other lines only need to be heard as separate changes. Longer, and a few in a row would hold up what the heir must act on. */
const LINE_SECONDS = 1;
/** A prompt or an ordinary line still waiting after this long is about something past. */
const STALE_SECONDS = 6;
const RANK: Record<SpokenKind, number> = { alarm: 0, lesson: 1, health: 2, news: 3, prompt: 4, line: 5 };

interface Waiting {
	text: string;
	kind: SpokenKind;
	/** What a lesson teaches, for `learned`. */
	topic?: string | undefined;
	waited: number;
}

/** Kinds that make a waiting line of theirs out of date. */
const REPLACES: Partial<Record<SpokenKind, readonly SpokenKind[]>> = { alarm: ['alarm', 'health'], health: ['alarm', 'health'], prompt: ['prompt'] };

/** How long a line keeps the region to itself. */
export function holdSeconds(text: string, kind: SpokenKind): number {
	return kind === 'lesson' ? Math.max(LESSON_SECONDS, text.length / CHARACTERS_A_SECOND) : LINE_SECONDS;
}

export class SpokenLines {
	private waiting: Waiting[] = [];
	/** The line in the region, while it still has it to itself. */
	private current: Waiting | null = null;
	private left = 0;
	/** Emptied on the last update for this line, so the same sentence twice is read twice. */
	private next: Waiting | null = null;

	constructor(private readonly write: (text: string) => void) {}

	say(text: string, kind: SpokenKind = 'line', topic?: string): void {
		const old = REPLACES[kind];
		if (old) this.waiting = this.waiting.filter((w) => !old.includes(w.kind));
		this.waiting.push({ text, kind, topic, waited: 0 });
		if (kind === 'alarm') this.interrupt();
	}

	/** Take a lesson off the air, and put it first in line to be said again. */
	private interrupt(): void {
		const cut = this.next ?? (this.left > 0 ? this.current : null);
		if (cut?.kind !== 'lesson') return;
		this.waiting.unshift(cut);
		this.next = null;
		this.left = 0;
	}

	/** Say this at once, and forget what was waiting: the heir fell, and none of it matters now. */
	now(text: string): void {
		this.waiting = [];
		this.next = null;
		this.left = 0;
		this.say(text);
	}

	/** Nothing can be used any more: a prompt still waiting names what is gone. */
	dropPrompt(): void {
		this.waiting = this.waiting.filter((w) => w.kind !== 'prompt');
		if (this.next?.kind === 'prompt') this.next = null;
	}

	/** The heir did what the lesson on `topic` says, or it is too late to: stop teaching it and give its place to what comes next. */
	learned(topic: string): void {
		this.waiting = this.waiting.filter((w) => w.topic !== topic);
		if (this.next?.topic === topic) this.next = null;
		if (this.current?.topic === topic) this.left = 0;
	}

	/** Once a frame, in real seconds: a screen reader goes on speaking under the pause menu. */
	update(realDt: number): void {
		this.left = Math.max(0, this.left - realDt);
		if (this.next) {
			this.write(this.next.text);
			this.current = this.next;
			this.left = holdSeconds(this.next.text, this.next.kind);
			this.next = null;
			return;
		}
		for (const w of this.waiting) w.waited += realDt;
		this.waiting = this.waiting.filter((w) => (w.kind !== 'line' && w.kind !== 'prompt') || w.waited < STALE_SECONDS);
		if (this.left > 0 || !this.waiting.length) return;
		// First come, first served within a kind: reduce keeps the earliest of equals.
		const next = this.waiting.reduce((a, b) => (RANK[b.kind] < RANK[a.kind] ? b : a));
		this.waiting.splice(this.waiting.indexOf(next), 1);
		this.next = next;
		this.write('');
	}
}
