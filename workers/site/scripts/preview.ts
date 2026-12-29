import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';

const server = createTestServer({
	workers: [
		{
			projectDir: new URL('../', import.meta.url),
		},
		{
			projectDir: new URL('../../site-classic/', import.meta.url),
		},
		{
			envOverrides: {
				DISCORD_BOT_TOKEN: bindings.text('placeholder-token'),
				DISCORD_GATEWAY_ENABLED: bindings.text('false'),
			},
			projectDir: new URL('../../discord-presence/', import.meta.url),
		},
	],
});

const { url } = await server.listen();
process.stdout.write(`The site is ready at ${url.href}\nPress Ctrl+C to stop it.\n`);
