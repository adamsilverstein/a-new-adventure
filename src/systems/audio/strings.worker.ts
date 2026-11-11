import { renderString, seededFor, type StringVoice } from './strings';

/** Renders guitar notes off the main thread for StringBank.warm (#262). */
self.onmessage = (e: MessageEvent<{ id: number; hz: number; voice: StringVoice; rate: number; seed: string }>) => {
	const { id, hz, voice, rate, seed } = e.data;
	const data = renderString(hz, voice, rate, 0.8, seededFor(seed));
	(self as unknown as Worker).postMessage({ id, data }, [data.buffer]);
};
