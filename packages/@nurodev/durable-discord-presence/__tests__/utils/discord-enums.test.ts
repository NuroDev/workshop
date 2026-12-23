import {
	ActivityType as DiscordActivityType,
	GatewayCloseCodes as DiscordGatewayCloseCodes,
	GatewayDispatchEvents as DiscordGatewayDispatchEvents,
	GatewayIntentBits as DiscordGatewayIntentBits,
	GatewayOpcodes as DiscordGatewayOpcodes,
} from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';

import {
	ActivityType,
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayIntentBits,
	GatewayOpcodes,
} from '#/utils/discord-enums.ts';

describe('discord enums', () => {
	it.for([
		{
			mirrored: ActivityType,
			name: 'ActivityType',
			real: DiscordActivityType,
		},
		{
			mirrored: GatewayCloseCodes,
			name: 'GatewayCloseCodes',
			real: DiscordGatewayCloseCodes,
		},
		{
			mirrored: GatewayDispatchEvents,
			name: 'GatewayDispatchEvents',
			real: DiscordGatewayDispatchEvents,
		},
		{
			mirrored: GatewayIntentBits,
			name: 'GatewayIntentBits',
			real: DiscordGatewayIntentBits,
		},
		{
			mirrored: GatewayOpcodes,
			name: 'GatewayOpcodes',
			real: DiscordGatewayOpcodes,
		},
	])('$name matches discord-api-types', ({ mirrored, real }, { expect }) => {
		expect(real).toMatchObject(mirrored);
	});
});
