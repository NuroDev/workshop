import { noGlobalSingleton } from '#/oxlint/rules/cloudflare/durable-objects/no-global-singleton.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/no-global-singleton', noGlobalSingleton, {
	invalid: [
		{
			code: /* javascript */ `const limiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName('global'));`,
			errors: [{ messageId: 'noGlobalSingleton' }],
			name: 'an id from a fixed name',
		},
		{
			code: /* javascript */ `const presence = this.env.PRESENCE.getByName(\`default\`);`,
			errors: [{ messageId: 'noGlobalSingleton' }],
			name: 'a stub from a template with no values',
		},
	],
	valid: [
		{
			code: /* javascript */ `const room = env.CHAT.getByName(roomId);\nconst game = env.GAME.idFromName(\`game-\${gameId}\`);`,
			name: 'a name from a value',
		},
		{
			code: /* javascript */ `env.CHAT.getByName(42);\nenv.CHAT.getByName();\nenv.CHAT.get(id);\ngetByName('global');\nenv.CHAT[method]('global');`,
			name: 'calls that only look alike',
		},
	],
});
