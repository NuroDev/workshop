import { noWebsocketClassState } from '#/oxlint/rules/cloudflare/durable-objects/no-websocket-class-state.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const UPGRADE = /* typescript */ `fetch(): Response { this.ctx.acceptWebSocket(server); return new Response(null, { status: 101 }); }`;

ruleTester.run(
	'cloudflare/durable-objects/no-websocket-class-state',
	noWebsocketClassState,
	{
		invalid: [
			{
				code: dedent /* typescript */ `
					class Chat extends DurableObject {
						private sessions = new Map<WebSocket, Session>();
						${UPGRADE}
					}
				`,
				errors: [
					{
						messageId: 'noWebsocketClassState',
					},
				],
				filename: 'chat.ts',
				name: 'a map keyed by WebSocket',
			},
			{
				code: dedent /* typescript */ `
					class Chat extends DurableObject {
						readonly clients: Set<WebSocket> = new Set();
						#peers: Array<WebSocket> = [];
						${UPGRADE}
					}
				`,
				errors: 2,
				filename: 'chat.ts',
				name: 'fields typed as collections of WebSockets',
			},
			{
				code: dedent /* typescript */ `
					const Chat = class extends DurableObject {
						host: WebSocket | null = null;
						${UPGRADE}
					};
				`,
				errors: [
					{
						messageId: 'noWebsocketClassState',
					},
				],
				filename: 'chat.ts',
				name: 'a single socket in a class expression',
			},
		],
		valid: [
			{
				code: dedent /* typescript */ `
					class Chat extends DurableObject {
						${UPGRADE}
						broadcast(text: string): void {
							for (const ws of this.ctx.getWebSockets()) ws.send(text);
						}
					}
				`,
				filename: 'chat.ts',
				name: 'sockets listed from the state',
			},
			{
				code: dedent /* typescript */ `
					class Gateway extends DurableObject {
						private socket: WebSocket | null = null;
					}
				`,
				filename: 'gateway.ts',
				name: 'an outgoing socket in a class that accepts none',
			},
			{
				code: dedent /* typescript */ `
					class Chat extends DurableObject {
						static registry = new Map<WebSocket, string>();
						pairs = new Map<string, WebSocketPair>();
						state = WebSocket.OPEN;
						count = 0;
						names = new Map();
						${UPGRADE}
					}
				`,
				filename: 'chat.ts',
				name: 'a static field, and fields that hold no sockets',
			},
			{
				code: dedent /* typescript */ `
					class Outer extends DurableObject {
						${UPGRADE}
					}
					class Other extends DurableObject {
						sockets = new Set<WebSocket>();
					}
					acceptWebSocket(server);
					state.acceptWebSocket(server);
				`,
				filename: 'outer.ts',
				name: 'a field in another class than the one that accepts',
			},
		],
	},
);
