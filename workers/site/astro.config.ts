import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

export default defineConfig({
	adapter: cloudflare({
		// The default provisions a Cloudflare Images binding, which nothing uses.
		imageService: 'passthrough',
	}),
	// A static build has no Worker, only assets.
	output: 'server',
	// The default provisions a KV namespace, which nothing uses.
	session: false,
	site: 'https://nuro.dev',
});
