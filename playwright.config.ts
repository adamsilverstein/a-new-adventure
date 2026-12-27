import { defineConfig, devices } from '@playwright/test';

/** Stable per-worktree port in 4200-4999, so parallel worktrees never share a preview server. */
function worktreePort(): number {
	let h = 0;
	for (const ch of process.cwd()) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
	return 4200 + (h % 800);
}

const PORT = Number(process.env.E2E_PORT ?? (process.env.CI ? 4173 : worktreePort()));

/**
 * Muted, so test runs never play the game's audio over whatever is on the machine. The fake output keeps the
 * audio clock running even when the host's speakers stall Chromium's real stream (#187).
 */
const MUTED = ['--mute-audio', '--disable-audio-output'];
const PHONE_SPECS = /[\\/]e2e[\\/]phone[\\/].+\.spec\.ts$/;

export default defineConfig({
	testDir: './e2e',
	// Software GL with several workers on a busy machine can starve a page for tens of seconds; game-flow
	// waits carry no shorter limits of their own, so this is the one budget (#159). Timing checks use game time.
	// CI's machines differ by nearly twice: the same passing test takes 33 s on one and 58 s on another.
	timeout: process.env.CI ? 120_000 : 60_000,
	// `expect` waits too: the heir may take longer than the default 5 s to get up where every frame is drawn in software.
	expect: { timeout: process.env.CI ? 20_000 : 5_000 },
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
	},
	projects: [
		{
			name: 'chromium',
			testIgnore: PHONE_SPECS,
			use: { ...devices['Desktop Chrome'], launchOptions: { args: MUTED } },
		},
		{
			// An iPhone held sideways, in Chromium's emulation (#430): no fine pointer, so the game boots on touch.
			// Only e2e/phone runs here, so the suite's time barely grows. Alone: `npx playwright test --project=phone`.
			name: 'phone',
			testMatch: PHONE_SPECS,
			use: { browserName: 'chromium', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, launchOptions: { args: MUTED } },
		},
	],
	webServer: {
		// A separate build with VITE_E2E=1 so URL test flags work; release builds ignore them.
		command: `npm run build:e2e && npx vite preview --outDir dist-e2e --port ${PORT}`,
		port: PORT,
		// Never reuse: a server already on this port may be another worktree's build.
		reuseExistingServer: false,
		timeout: 120_000,
	},
});
