/**
 * `discord-api-types` ships CommonJS, so importing any value from it bundles the whole
 * package. Mirroring the few members used keeps it a type-only dependency.
 */
/* oxlint-disable typescript/no-unsafe-enum-assignment -- Mirrors enum members by value; `__tests__/lib/discord-enums.test.ts` checks them. */
import type {
	AllowedMentionsTypes as DiscordAllowedMentionsTypes,
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	MessageFlags as DiscordMessageFlags,
	SeparatorSpacingSize as DiscordSeparatorSpacingSize,
} from 'discord-api-types/v10';

export const AllowedMentionsTypes = {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A string cannot be compared to a string enum.
	Everyone: 'everyone' as DiscordAllowedMentionsTypes.Everyone,
} as const;

export const ButtonStyle = {
	Link: 5 as DiscordButtonStyle.Link,
} as const;

export const ComponentType = {
	ActionRow: 1 as DiscordComponentType.ActionRow,
	Button: 2 as DiscordComponentType.Button,
	Collapsible: 24 as DiscordComponentType.Collapsible,
	Container: 17 as DiscordComponentType.Container,
	Section: 9 as DiscordComponentType.Section,
	Separator: 14 as DiscordComponentType.Separator,
	TextDisplay: 10 as DiscordComponentType.TextDisplay,
	Thumbnail: 11 as DiscordComponentType.Thumbnail,
} as const;

export const MessageFlags = {
	IsComponentsV2: 32_768 as DiscordMessageFlags.IsComponentsV2,
} as const;

export const SeparatorSpacingSize = {
	Small: 1 as DiscordSeparatorSpacingSize.Small,
} as const;
