import { noGlobalSingleton } from '#/oxlint/rules/cloudflare/durable-objects/no-global-singleton.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/no-global-singleton', noGlobalSingleton, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const limiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName('global'));
			`,
			errors: [
				{
					messageId: 'noGlobalSingleton',
				},
			],
			name: 'an id from a fixed name',
		},
		{
			code: dedent /* javascript */ `
				const presence = this.env.PRESENCE.getByName(\`default\`);
			`,
			errors: [
				{
					messageId: 'noGlobalSingleton',
				},
			],
			name: 'a stub from a template with no values',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const room = env.CHAT.getByName(roomId);
				const game = env.GAME.idFromName(\`game-\${gameId}\`);
			`,
			name: 'a name from a value',
		},
		{
			code: dedent /* javascript */ `
				env.CHAT.getByName(42);
				env.CHAT.getByName();
				env.CHAT.get(id);
				getByName('global');
				env.CHAT[method]('global');
			`,
			name: 'calls that only look alike',
		},
	],
});
