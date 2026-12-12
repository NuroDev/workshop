import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

export const oxlint = {
	env: cloudflare.env,
	extends: cloudflare.extends,
	ignorePatterns: [...cloudflare.ignorePatterns],
} satisfies OxlintConfig;
