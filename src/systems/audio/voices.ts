/** A playing cue: when it ends on the context clock, and how to cut it short. */
export interface Voice {
	cue: string;
	end: number;
	stop(): void;
}

/**
 * Caps how many cues sound at once. When full, the oldest voice is cut so the
 * newest hit always plays: the latest smash is the one the player is looking at.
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
			this.voices.shift()!.stop();
			this.stolen++;
		}
		this.voices.push(voice);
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
