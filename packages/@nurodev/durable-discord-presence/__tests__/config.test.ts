import { describe, it } from 'vite-plus/test';

import { env, exports } from '#/config.ts';
import { DurableDiscordPresence } from '#/index.ts';
import { DurableDiscordPresenceEnvSchema } from '#/schemas/env.schema.ts';

describe('env', () => {
	it('binds every variable that the object requires', ({ expect }) => {
		const values = Object.fromEntries(Object.keys(env).map((name) => [name, '1']));

		const result = DurableDiscordPresenceEnvSchema.safeParse(values);
		expect(result.success).toBe(true);
	});

	it('binds each variable as a secret', ({ expect }) => {
		expect(env).toEqual({
			DISCORD_BOT_TOKEN: {
				type: 'secret',
			},
			DISCORD_USER_IDS: {
				type: 'secret',
			},
		});
	});
});

describe('exports', () => {
	it('declares the object under the name of its class', ({ expect }) => {
		expect(Object.keys(exports)).toEqual([DurableDiscordPresence.name]);
	});

	it('declares the object as SQLite-backed', ({ expect }) => {
		expect(exports.DurableDiscordPresence).toMatchObject({
			storage: 'sqlite',
			type: 'durable-object',
		});
	});
});
