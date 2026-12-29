import { preferHibernatableWebsocket } from '#/oxlint/rules/cloudflare/durable-objects/prefer-hibernatable-websocket.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/prefer-hibernatable-websocket',
	preferHibernatableWebsocket,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Room extends DurableObject {
						fetch() {
							const { 0: client, 1: server } = new WebSocketPair();
							server.accept();
						}
					}
				`,
				errors: [
					{
						messageId: 'preferHibernatableWebsocket',
					},
				],
				name: 'a socket of a destructured pair',
			},
			{
				code: dedent /* javascript */ `
					class Room extends DurableObject {
						fetch() {
							const [, server] = Object.values(new WebSocketPair());
							server.accept();
						}
					}
				`,
				errors: [
					{
						messageId: 'preferHibernatableWebsocket',
					},
				],
				name: 'a socket from the values of a pair',
			},
			{
				code: dedent /* javascript */ `
					class Room extends Base {
						fetch() {
							const pair = new WebSocketPair();
							const server = pair[1];
							server.accept();
							pair[0].accept();
						}
					}
				`,
				errors: [
					{
						messageId: 'preferHibernatableWebsocket',
					},
					{
						messageId: 'preferHibernatableWebsocket',
					},
				],
				name: 'sockets read from a pair, in a class that inherits from another',
			},
			{
				code: dedent /* javascript */ `
					class Room extends DurableObject {
						fetch() {
							const { 1: server, ...rest } = new WebSocketPair();
							const [client, ...others] = Object.values(new WebSocketPair());
							server.accept();
							client.accept();
						}
					}
				`,
				errors: [
					{
						messageId: 'preferHibernatableWebsocket',
					},
					{
						messageId: 'preferHibernatableWebsocket',
					},
				],
				name: 'sockets destructured beside a rest element',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Room extends DurableObject {
						fetch() {
							const { 1: server } = new WebSocketPair();
							this.ctx.acceptWebSocket(server);
						}
					}
				`,
				name: 'a socket that can hibernate',
			},
			{
				code: dedent /* javascript */ `
					class Room extends DurableObject {
						async connect() {
							const { webSocket } = await fetch(url, {
								headers,
							});
							webSocket.accept();
							const socket = new WebSocket(url);
							socket.accept();
						}
					}
				`,
				name: 'an outgoing connection',
			},
			{
				code: dedent /* javascript */ `
					class Api extends WorkerEntrypoint {
						fetch() {
							const { 1: server } = new WebSocketPair();
							server.accept();
						}
					}
				`,
				name: 'a Worker entrypoint, which cannot hibernate',
			},
			{
				code: dedent /* javascript */ `
					export default {
						fetch() {
							const { 1: server } = new WebSocketPair();
							server.accept();
						},
					};
				`,
				name: 'a Worker that is not a class',
			},
			{
				code: dedent /* javascript */ `
					class Proxy {
						open() {
							const { 1: server } = new WebSocketPair();
							server.accept();
						}
					}
				`,
				name: 'a class that inherits from nothing',
			},
		],
	},
);
