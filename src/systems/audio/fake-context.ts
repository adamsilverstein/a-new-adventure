/**
 * Just enough of BaseAudioContext for unit tests: nodes record their params
 * and connections, sources record start and stop. Never imported by game code.
 */
export class FakeParam {
	value: number;
	/** Last value a ramp or target asked for. */
	target: number;
	constructor(v = 1) {
		this.value = v;
		this.target = v;
	}
	setValueAtTime(v: number) {
		this.value = v;
		this.target = v;
		return this;
	}
	setTargetAtTime(v: number) {
		this.target = v;
		return this;
	}
	exponentialRampToValueAtTime(v: number) {
		this.target = v;
		return this;
	}
	linearRampToValueAtTime(v: number) {
		this.target = v;
		return this;
	}
}

export class FakeNode {
	readonly outputs: FakeNode[] = [];
	constructor(readonly kind: string) {}
	connect<T extends FakeNode>(to: T): T {
		this.outputs.push(to);
		return to;
	}
	disconnect() {
		this.outputs.length = 0;
	}
}

class FakeSource extends FakeNode {
	readonly frequency = new FakeParam(440);
	readonly playbackRate = new FakeParam(1);
	type = 'sine';
	buffer: unknown = null;
	started: number | null = null;
	stopped: number | null = null;
	start(t: number) {
		this.started = t;
	}
	stop(t: number) {
		this.stopped = this.stopped === null ? t : Math.min(this.stopped, t);
	}
}

export class FakeAudioContext {
	currentTime = 0;
	sampleRate = 8000;
	state: AudioContextState = 'running';
	/** False stands in for a browser still waiting on a user activation: `resume` stays pending. */
	allowResume = true;
	resumes = 0;
	suspends = 0;
	private readonly stateListeners = new Set<() => void>();
	readonly destination = new FakeNode('destination');
	readonly sources: FakeSource[] = [];
	readonly gains: (FakeNode & { gain: FakeParam })[] = [];
	createGain() {
		const n = Object.assign(new FakeNode('gain'), { gain: new FakeParam(1) });
		this.gains.push(n);
		return n;
	}
	createDynamicsCompressor() {
		return Object.assign(new FakeNode('compressor'), { threshold: new FakeParam(0), ratio: new FakeParam(1) });
	}
	createStereoPanner() {
		return Object.assign(new FakeNode('panner'), { pan: new FakeParam(0) });
	}
	createBiquadFilter() {
		return Object.assign(new FakeNode('filter'), { type: 'lowpass', Q: new FakeParam(1), frequency: new FakeParam(350) });
	}
	createDelay() {
		return Object.assign(new FakeNode('delay'), { delayTime: new FakeParam(0) });
	}
	createConvolver() {
		return Object.assign(new FakeNode('convolver'), { buffer: null as unknown });
	}
	createOscillator() {
		const s = new FakeSource('oscillator');
		this.sources.push(s);
		return s;
	}
	createBufferSource() {
		const s = new FakeSource('buffer');
		this.sources.push(s);
		return s;
	}
	createBuffer(channels: number, length: number, sampleRate = this.sampleRate) {
		const data = Array.from({ length: channels }, () => new Float32Array(length));
		return { length, sampleRate, numberOfChannels: channels, duration: length / sampleRate, getChannelData: (c: number) => data[c]! };
	}
	resume() {
		this.resumes++;
		if (!this.allowResume) return new Promise<void>(() => {});
		this.setState('running');
		return Promise.resolve();
	}
	suspend() {
		this.suspends++;
		this.setState('suspended');
		return Promise.resolve();
	}
	close() {
		this.setState('closed');
		return Promise.resolve();
	}
	addEventListener(_type: 'statechange', fn: () => void) {
		this.stateListeners.add(fn);
	}
	removeEventListener(_type: 'statechange', fn: () => void) {
		this.stateListeners.delete(fn);
	}
	/** Change state as the browser would, telling `statechange` listeners. */
	setState(state: AudioContextState) {
		if (state === this.state) return;
		this.state = state;
		for (const fn of [...this.stateListeners]) fn();
	}
	/** Typed as the real thing for code under test. */
	asContext(): BaseAudioContext {
		return this as unknown as BaseAudioContext;
	}
}
