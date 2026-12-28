/**
 * `discord-api-types` ships CommonJS, so importing any value from it bundles the whole
 * package. Mirroring the few members used keeps it a type-only dependency.
 */
/* oxlint-disable typescript/no-unsafe-enum-assignment -- Mirrors enum members by value; `satisfies` checks each one. */
import type {
	AllowedMentionsTypes as DiscordAllowedMentionsTypes,
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	MessageFlags as DiscordMessageFlags,
	SeparatorSpacingSize as DiscordSeparatorSpacingSize,
} from 'discord-api-types/v10';

export const AllowedMentionsTypes = {
	Everyone:
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A string cannot be compared to a string enum.
		'everyone' satisfies `${DiscordAllowedMentionsTypes.Everyone}` as DiscordAllowedMentionsTypes.Everyone,
} as const;

export const ButtonStyle = {
	Link: 5 satisfies DiscordButtonStyle.Link as DiscordButtonStyle.Link,
} as const;

export const ComponentType = {
	ActionRow:
		1 satisfies DiscordComponentType.ActionRow as DiscordComponentType.ActionRow,
	Button: 2 satisfies DiscordComponentType.Button as DiscordComponentType.Button,
	Collapsible:
		24 satisfies DiscordComponentType.Collapsible as DiscordComponentType.Collapsible,
	Container:
		17 satisfies DiscordComponentType.Container as DiscordComponentType.Container,
	Section: 9 satisfies DiscordComponentType.Section as DiscordComponentType.Section,
	Separator:
		14 satisfies DiscordComponentType.Separator as DiscordComponentType.Separator,
	TextDisplay:
		10 satisfies DiscordComponentType.TextDisplay as DiscordComponentType.TextDisplay,
	Thumbnail:
		11 satisfies DiscordComponentType.Thumbnail as DiscordComponentType.Thumbnail,
} as const;

export const MessageFlags = {
	IsComponentsV2:
		32_768 satisfies DiscordMessageFlags.IsComponentsV2 as DiscordMessageFlags.IsComponentsV2,
} as const;

export const SeparatorSpacingSize = {
	Small: 1 satisfies DiscordSeparatorSpacingSize.Small as DiscordSeparatorSpacingSize.Small,
} as const;
