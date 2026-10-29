import { defineConfig, devices } from '@playwright/test';

// Parallel worktrees each need their own port: E2E_PORT=4174 npm run e2e.
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
	testDir: './e2e',
	timeout: 30_000,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		// A separate build with VITE_E2E=1 so URL test flags work; release builds ignore them.
		command: `npm run build:e2e && npx vite preview --outDir dist-e2e --port ${PORT}`,
		port: PORT,
		// Never reuse: a server already on this port may be another worktree's build.
		reuseExistingServer: false,
		timeout: 120_000,
	},
});
