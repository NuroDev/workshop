import { preferRpc } from '#/oxlint/rules/cloudflare/durable-objects/prefer-rpc.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/prefer-rpc', preferRpc, {
	invalid: [
		{
			code: dedent /* javascript */ `
				class Chat extends DurableObject {
					async fetch(request) {
						const { text } = await request.json();
						return Response.json(this.send(text));
					}
				}
			`,
			errors: [
				{
					messageId: 'preferRpc',
				},
			],
			name: 'a `fetch` that routes requests',
		},
		{
			code: dedent /* javascript */ `
				class Chat extends BaseRoom {
					fetch() {
						return new Response('ok');
					}
				}
			`,
			errors: [
				{
					messageId: 'preferRpc',
				},
			],
			name: 'a class that inherits from another Durable Object',
		},
		{
			code: dedent /* javascript */ `
				const Chat = class extends DurableObject {
					fetch() {
						return new Response('ok');
					}
				};
				class Lobby extends DurableObject {
					fetch() {
						this.ctx.acceptWebSocket(server);
					}
				}
			`,
			errors: [
				{
					messageId: 'preferRpc',
				},
			],
			name: 'a class expression, next to a class that accepts a WebSocket',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				class Chat extends DurableObject {
					fetch(request) {
						const { 0: client, 1: server } = new WebSocketPair();
						this.ctx.acceptWebSocket(server);
						return new Response(null, {
							status: 101,
							webSocket: client,
						});
					}
				}
			`,
			name: 'a `fetch` that accepts a WebSocket',
		},
		{
			code: dedent /* javascript */ `
				class Chat extends DurableObject {
					fetch(request) {
						return this.upgrade(request);
					}
					upgrade(request) {
						this.ctx.acceptWebSocket(server);
					}
				}
			`,
			name: 'a `fetch` that hands the upgrade to another method',
		},
		{
			code: dedent /* javascript */ `
				class Chat extends DurableObject {
					async send(text) {
						return text;
					}
				}
			`,
			name: 'RPC methods only',
		},
		{
			code: dedent /* javascript */ `
				class Api extends WorkerEntrypoint {
					fetch() {
						return new Response('ok');
					}
				}
				class Client {
					fetch() {
						return 1;
					}
				}
			`,
			name: 'a Worker entrypoint, and a class without a parent',
		},
		{
			code: dedent /* javascript */ `
				class Chat extends DurableObject {
					static fetch() {}
					get fetch() {
						return 1;
					}
					['fe' + 'tch']() {}
					[fetch]() {}
					load() {
						return fetch(url);
					}
				}
			`,
			name: 'members named `fetch` that are not the handler',
		},
		{
			code: dedent /* javascript */ `
				const handler = {
					fetch() {
						return new Response('ok');
					},
				};
				acceptWebSocket(socket);
				state.acceptWebSocket(socket);
			`,
			name: 'a `fetch` and `acceptWebSocket()` outside a class',
		},
	],
});
