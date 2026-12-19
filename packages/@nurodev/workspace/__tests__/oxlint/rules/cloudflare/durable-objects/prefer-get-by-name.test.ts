import { preferGetByName } from '#/oxlint/rules/cloudflare/durable-objects/prefer-get-by-name.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/prefer-get-by-name', preferGetByName, {
	invalid: [
		{
			code: /* javascript */ `const stub = env.CHAT.get(env.CHAT.idFromName(roomId));`,
			errors: [{ messageId: 'preferGetByName' }],
			name: 'an inline id',
			output: /* javascript */ `const stub = env.CHAT.getByName(roomId);`,
		},
		{
			code: /* javascript */ `const stub = this.env.GAME.get(this.env.GAME.idFromName(\`game-\${id}\`), { locationHint: 'weur' });`,
			errors: [{ messageId: 'preferGetByName' }],
			name: 'an inline id with options',
			output: /* javascript */ `const stub = this.env.GAME.getByName(\`game-\${id}\`, { locationHint: 'weur' });`,
		},
		{
			code: /* javascript */ `const id = env.CHAT.idFromName(roomId);\nconst stub = env.CHAT.get(id);`,
			errors: [{ messageId: 'preferGetByName' }],
			name: 'an id held in a `const`, which is not fixed',
			output: null,
		},
		{
			code: /* javascript */ `const id = env.CHAT.idFromName(roomId);\nfunction connect() { return env.CHAT.get(id); }`,
			errors: [{ messageId: 'preferGetByName' }],
			name: 'an id held in a `const` of an outer scope',
			output: null,
		},
	],
	valid: [
		{
			code: /* javascript */ `const stub = env.CHAT.getByName(roomId);`,
			name: '`getByName`',
		},
		{
			code: /* javascript */ `const stub = env.CHAT.get(env.CHAT.idFromString(hex));\nconst other = env.CHAT.get(env.CHAT.newUniqueId());`,
			name: 'an id that does not come from a name',
		},
		{
			code: /* javascript */ `const stub = env.CHAT.get(env.LOBBY.idFromName(roomId));`,
			name: 'an id from another namespace',
		},
		{
			code: /* javascript */ `let id = env.CHAT.idFromName(roomId);\nenv.CHAT.get(id);\nfunction connect(id) { return env.CHAT.get(id); }\nenv.CHAT.get(unknown);`,
			name: 'an id held in a `let`, a parameter, or a global',
		},
		{
			code: /* javascript */ `map.get();\nget(env.CHAT.idFromName(roomId));\nenv.CHAT.get(env.CHAT.idFromName(a, b));\nenv.CHAT.get(env.CHAT.idFromName);\nenv.CHAT.get(id.idFromName(roomId).toString());`,
			name: 'calls that only look alike',
		},
	],
});
