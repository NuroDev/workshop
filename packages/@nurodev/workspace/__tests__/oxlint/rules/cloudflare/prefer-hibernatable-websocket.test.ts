import { it } from 'vite-plus/test';

import { preferHibernatableWebsocket } from '#/oxlint/rules/cloudflare/prefer-hibernatable-websocket.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'src/base.ts': `
		import { DurableObject } from 'cloudflare:workers';

		export class Base extends DurableObject {}
		export class Scheduler extends Base {
			async alarm() {}
		}
	`,
});
const filename = resolveFixture('src/index.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/prefer-hibernatable-websocket']).toBe(
		'error',
	);
});

ruleTester.run('cloudflare/prefer-hibernatable-websocket', preferHibernatableWebsocket, {
	invalid: [
		{
			code: 'class Room extends DurableObject { fetch() { const { 0: client, 1: server } = new WebSocketPair(); server.accept(); } }',
			errors: [{ messageId: 'preferHibernatableWebsocket' }],
			filename,
			name: 'a socket of a destructured pair',
		},
		{
			code: 'class Room extends DurableObject { fetch() { const [, server] = Object.values(new WebSocketPair()); server.accept(); } }',
			errors: 1,
			filename,
			name: 'a socket from the values of a pair',
		},
		{
			code: "import { Base } from './base.ts'; class Room extends Base { fetch() { const pair = new WebSocketPair(); const server = pair[1]; server.accept(); pair[0].accept(); } }",
			errors: 2,
			filename,
			name: 'a socket read from a pair, in a class that inherits from a Durable Object',
		},
	],
	valid: [
		{
			code: 'class Room extends DurableObject { fetch() { const { 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server); } }',
			filename,
			name: 'a socket that can hibernate',
		},
		{
			code: 'class Room extends DurableObject { async connect() { const { webSocket } = await fetch(url, { headers }); webSocket.accept(); const { ...rest } = new WebSocketPair(); accept(); } }',
			filename,
			name: 'an outgoing connection',
		},
		{
			code: 'const { 1: server } = new WebSocketPair(); server.accept(); class Proxy { open() { server.accept(); } }',
			filename,
			name: 'a socket outside a Durable Object',
		},
	],
});
