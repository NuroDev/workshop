import { preferGetByName } from '#/oxlint/rules/cloudflare/durable-objects/prefer-get-by-name.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/prefer-get-by-name', preferGetByName, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const stub = env.CHAT.get(env.CHAT.idFromName(roomId));
			`,
			errors: [
				{
					messageId: 'preferGetByName',
				},
			],
			name: 'an inline id',
			output: dedent /* javascript */ `
				const stub = env.CHAT.getByName(roomId);
			`,
		},
		{
			code: dedent /* javascript */ `
				const stub = this.env.GAME.get(this.env.GAME.idFromName(\`game-\${id}\`), {
					locationHint: 'weur',
				});
			`,
			errors: [
				{
					messageId: 'preferGetByName',
				},
			],
			name: 'an inline id with options',
			output: dedent /* javascript */ `
				const stub = this.env.GAME.getByName(\`game-\${id}\`, {
					locationHint: 'weur',
				});
			`,
		},
		{
			code: dedent /* javascript */ `
				const id = env.CHAT.idFromName(roomId);
				const stub = env.CHAT.get(id);
			`,
			errors: [
				{
					messageId: 'preferGetByName',
				},
			],
			name: 'an id held in a `const`, which is not fixed',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const id = env.CHAT.idFromName(roomId);
				function connect() {
					return env.CHAT.get(id);
				}
			`,
			errors: [
				{
					messageId: 'preferGetByName',
				},
			],
			name: 'an id held in a `const` of an outer scope',
			output: null,
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const stub = env.CHAT.getByName(roomId);
			`,
			name: '`getByName`',
		},
		{
			code: dedent /* javascript */ `
				const stub = env.CHAT.get(env.CHAT.idFromString(hex));
				const other = env.CHAT.get(env.CHAT.newUniqueId());
			`,
			name: 'an id that does not come from a name',
		},
		{
			code: dedent /* javascript */ `
				const stub = env.CHAT.get(env.LOBBY.idFromName(roomId));
			`,
			name: 'an id from another namespace',
		},
		{
			code: dedent /* javascript */ `
				let id = env.CHAT.idFromName(roomId);
				env.CHAT.get(id);
				function connect(id) {
					return env.CHAT.get(id);
				}
				env.CHAT.get(unknown);
			`,
			name: 'an id held in a `let`, a parameter, or a global',
		},
		{
			code: dedent /* javascript */ `
				map.get();
				get(env.CHAT.idFromName(roomId));
				env.CHAT.get(env.CHAT.idFromName(a, b));
				env.CHAT.get(env.CHAT.idFromName);
				env.CHAT.get(id.idFromName(roomId).toString());
			`,
			name: 'calls that only look alike',
		},
	],
});
