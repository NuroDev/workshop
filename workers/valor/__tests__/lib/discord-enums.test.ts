import {
	AllowedMentionsTypes as DiscordAllowedMentionsTypes,
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	MessageFlags as DiscordMessageFlags,
	SeparatorSpacingSize as DiscordSeparatorSpacingSize,
} from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';

import {
	AllowedMentionsTypes,
	ButtonStyle,
	ComponentType,
	MessageFlags,
	SeparatorSpacingSize,
} from '#/lib/discord-enums.ts';

describe('discord enums', () => {
	it.for([
		{
			mirrored: AllowedMentionsTypes,
			name: 'AllowedMentionsTypes',
			real: DiscordAllowedMentionsTypes,
		},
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
			mirrored: MessageFlags,
			name: 'MessageFlags',
			real: DiscordMessageFlags,
		},
		{
			mirrored: SeparatorSpacingSize,
			name: 'SeparatorSpacingSize',
			real: DiscordSeparatorSpacingSize,
		},
	])('$name matches discord-api-types', ({ mirrored, real }, { expect }) => {
		expect(real).toMatchObject(mirrored);
	});
});
