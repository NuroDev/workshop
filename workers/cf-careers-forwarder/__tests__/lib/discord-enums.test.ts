import {
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	InteractionResponseType as DiscordInteractionResponseType,
	InteractionType as DiscordInteractionType,
} from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';

import {
	ButtonStyle,
	ComponentType,
	InteractionResponseType,
	InteractionType,
} from '#/lib/discord-enums.ts';

describe('discord enums', () => {
	it.for([
		{
			mirrored: ButtonStyle,
			name: 'ButtonStyle',
			real: DiscordButtonStyle,
		},
		{
			mirrored: ComponentType,
			name: 'ComponentType',
			real: DiscordComponentType,
		},
		{
			mirrored: InteractionResponseType,
			name: 'InteractionResponseType',
			real: DiscordInteractionResponseType,
		},
		{
			mirrored: InteractionType,
			name: 'InteractionType',
			real: DiscordInteractionType,
		},
	])('$name matches discord-api-types', ({ mirrored, real }, { expect }) => {
		expect(real).toMatchObject(mirrored);
	});
});
