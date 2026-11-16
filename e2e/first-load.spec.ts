import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

/**
 * What the page fetches before anything runs (#289): index.html's script and preloads, and
 * every chunk they import statically. The river kit, the troll's kit body, the set-piece look
 * and the music must stay out of it: each is a dynamic import, fetched once a run has started.
 */
test('the first load leaves the river kit, the troll body, the set-piece look and the music for later', async ({ request }) => {
	const html = await (await request.get('/')).text();
	const queue = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]!);
	expect(queue.length).toBeGreaterThan(0);
	const eager = new Map<string, number>();
	let dynamic = '';
	while (queue.length) {
		const file = queue.pop()!;
		if (eager.has(file)) continue;
		const body = await (await request.get(`/${file}`)).body();
		eager.set(file, gzipSync(body, { level: 9 }).length);
		const code = body.toString('utf8');
		dynamic += code;
		// Static imports only: `import ... from"./x.js"` and `import"./x.js"`, never `import("./x.js")`.
		for (const m of code.matchAll(/(?:from|import)\s*"\.\/([\w.-]+\.js)"/g)) queue.push(`assets/${m[1]}`);
	}
	const names = [...eager.keys()].map((f) => f.replace(/^assets\/|-[\w-]{8}\.js$/g, ''));
	const kB = (bytes: number) => (bytes / 1000).toFixed(1);
	console.log(`first-load JS (this build has the test flags on; docs/M3A-INTEGRATION.md has the release numbers): ${[...eager].map(([f, n]) => `${f} ${kB(n)} kB`).join(', ')}; total ${kB([...eager.values()].reduce((a, b) => a + b, 0))} kB gzip`);
	for (const lazy of ['river', 'troll-kit-body', 'look', 'music']) {
		expect(names, `${lazy} is in the first load`).not.toContain(lazy);
		// It is still there to be fetched later.
		expect(new RegExp(`${lazy}-[\\w-]{8}\\.js`).test(dynamic), `no ${lazy} chunk is named in the first-load code`).toBe(true);
	}
});
