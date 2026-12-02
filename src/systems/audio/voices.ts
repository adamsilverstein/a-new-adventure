/** A playing cue: when it ends on the context clock, and how to cut it short. */
export interface Voice {
	cue: string;
	end: number;
	/** A low-priority cue (footsteps): cut before any other voice. */
	low?: boolean;
	stop(): void;
}

/**
 * Caps how many cues sound at once. When full, the oldest voice is cut so the
 * newest hit always plays: the latest smash is the one the player is looking at.
 * Low-priority voices go first, oldest first.
 */
export class VoicePool {
	private readonly voices: Voice[] = [];
	/** Voices cut early since the start, for the debug hook. */
	stolen = 0;

	constructor(readonly max: number) {}

	get size(): number {
		return this.voices.length;
	}

	/** Forget voices that have finished by `now`, then add `voice`, cutting the oldest if full. */
	add(voice: Voice, now: number): void {
		this.prune(now);
		while (this.voices.length >= this.max) {
			const low = this.voices.findIndex((v) => v.low);
			this.voices.splice(Math.max(0, low), 1)[0]!.stop();
			this.stolen++;
		}
		this.voices.push(voice);
	}

	/** Whether every slot is taken at `now`. */
	full(now: number): boolean {
		this.prune(now);
		return this.voices.length >= this.max;
	}

	/** Whether any voice that isn't low priority is sounding at `now`. */
	busy(now: number): boolean {
		this.prune(now);
		return this.voices.some((v) => !v.low);
	}

	prune(now: number): void {
		for (let i = this.voices.length - 1; i >= 0; i--) if (this.voices[i]!.end <= now) this.voices.splice(i, 1);
	}

	clear(): void {
		for (const v of this.voices) v.stop();
		this.voices.length = 0;
	}

	cues(): string[] {
		return this.voices.map((v) => v.cue);
	}
}
