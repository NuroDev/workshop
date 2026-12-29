import { defineConfig } from '@playwright/test';
import type { ViewportSize } from '@playwright/test';
import playwright from '@playwright/test/package.json' with { type: 'json' };

const BROWSER_PORT = 4_322;
const IMAGE_DOWNLOAD_TIMEOUT = 600_000;
// The default of 0.2 misses text that turns one shade darker.
const SCREENSHOT_THRESHOLD = 0.02;
const SITE_URL = 'http://localhost:4323';

const DESKTOP = {
	height: 800,
	width: 1_280,
} satisfies ViewportSize;
const MOBILE = {
	height: 844,
	width: 390,
} satisfies ViewportSize;

export default defineConfig({
	expect: {
		toHaveScreenshot: {
			threshold: SCREENSHOT_THRESHOLD,
		},
		toMatchSnapshot: {
			threshold: SCREENSHOT_THRESHOLD,
		},
	},
	forbidOnly: Boolean(process.env.CI),
	fullyParallel: true,
	projects: [
		{
			name: 'desktop-dark',
			testMatch: 'pages.spec.ts',
			use: {
				colorScheme: 'dark',
				viewport: DESKTOP,
			},
		},
		{
			name: 'desktop-light',
			testMatch: 'pages.spec.ts',
			use: {
				colorScheme: 'light',
				viewport: DESKTOP,
			},
		},
		{
			name: 'mobile-dark',
			testMatch: 'pages.spec.ts',
			use: {
				colorScheme: 'dark',
				viewport: MOBILE,
			},
		},
		{
			name: 'mobile-light',
			testMatch: 'pages.spec.ts',
			use: {
				colorScheme: 'light',
				viewport: MOBILE,
			},
		},
		{
			name: 'effects',
			testMatch: 'effects.spec.ts',
			use: {
				colorScheme: 'dark',
				contextOptions: {
					reducedMotion: 'no-preference',
				},
				viewport: DESKTOP,
			},
		},
		{
			name: 'og-image',
			testMatch: 'og-images.spec.ts',
		},
		{
			name: 'toggles',
			testMatch: 'toggles.spec.ts',
		},
		{
			name: 'widgets',
			testMatch: 'widgets.spec.ts',
		},
	],
	reporter: [
		['list'],
		[
			'html',
			{
				open: 'never',
			},
		],
	],
	snapshotPathTemplate: '{testDir}/__screenshots__/{arg}/{projectName}{ext}',
	testDir: '__tests__/visual',
	use: {
		baseURL: SITE_URL,
		connectOptions: {
			// The browser runs in a container, and reaches the site through this process.
			exposeNetwork: '<loopback>',
			wsEndpoint: `ws://127.0.0.1:${BROWSER_PORT}/`,
		},
		contextOptions: {
			// Stops the wave of the hero, which would differ in every screenshot.
			reducedMotion: 'reduce',
		},
	},
	webServer: [
		{
			command: `astro preview --port ${new URL(SITE_URL).port}`,
			env: {
				// Astro moves the server to the background when it detects an AI agent.
				ASTRO_PREVIEW_BACKGROUND: '0',
			},
			url: SITE_URL,
		},
		{
			// Fonts render differently on each system, so every machine draws in the same Linux image.
			command: [
				'docker run --rm --init',
				`--publish 127.0.0.1:${BROWSER_PORT}:3000`,
				'--user pwuser --workdir /home/pwuser',
				`mcr.microsoft.com/playwright:v${playwright.version}-noble`,
				`npx -y playwright@${playwright.version} run-server --port 3000 --host 0.0.0.0`,
			].join(' '),
			gracefulShutdown: {
				signal: 'SIGTERM',
				timeout: 5_000,
			},
			timeout: IMAGE_DOWNLOAD_TIMEOUT,
			wait: {
				stdout: /Listening on/u,
			},
		},
	],
});
