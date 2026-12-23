import { describe, it } from 'vite-plus/test';

import { DurableDiscordPresenceEnvSchema } from '#/schemas/env.schema.ts';
import type { DurableDiscordPresenceEnv } from '#/schemas/env.schema.ts';

const REQUIRED = {
	DISCORD_BOT_TOKEN: 'token',
	DISCORD_USER_IDS: '1',
} satisfies DurableDiscordPresenceEnv;

describe('DurableDiscordPresenceEnvSchema', () => {
	it('enables the gateway when `DISCORD_GATEWAY_ENABLED` is absent', ({ expect }) => {
		const options = DurableDiscordPresenceEnvSchema.parse(REQUIRED);

		expect(options).toEqual({
			gatewayEnabled: true,
			token: 'token',
			userIds: ['1'],
		});
	});

	it.for([
		{
			gatewayEnabled: true,
			value: 'true',
		},
		{
			gatewayEnabled: false,
			value: 'false',
		},
	])(
		'reads `DISCORD_GATEWAY_ENABLED` of `$value` as $gatewayEnabled',
		({ gatewayEnabled, value }, { expect }) => {
			const options = DurableDiscordPresenceEnvSchema.parse({
				...REQUIRED,
				DISCORD_GATEWAY_ENABLED: value,
			});

			expect(options.gatewayEnabled).toBe(gatewayEnabled);
		},
	);

	it.for([
		{
			value: '',
		},
		{
			value: '0',
		},
		{
			value: '1',
		},
		{
			value: 'FALSE',
		},
		{
			value: 'no',
		},
		{
			value: 'off',
		},
		{
			value: 'True',
		},
	])('rejects `DISCORD_GATEWAY_ENABLED` of `$value`', ({ value }, { expect }) => {
		const result = DurableDiscordPresenceEnvSchema.safeParse({
			...REQUIRED,
			DISCORD_GATEWAY_ENABLED: value,
		});

		expect(result.success).toBe(false);
	});
});
