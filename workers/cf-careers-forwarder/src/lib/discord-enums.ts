/**
 * The `discord-api-types/v10` enum members this Worker reads at runtime.
 *
 * `discord-api-types` ships CommonJS, so importing any value from it bundles the whole
 * package. Mirroring the few members used keeps it a type-only dependency.
 */
/* oxlint-disable typescript/no-unsafe-enum-assignment -- Mirrors enum members by value; `satisfies` checks each one. */
import type {
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	InteractionResponseType as DiscordInteractionResponseType,
	InteractionType as DiscordInteractionType,
} from 'discord-api-types/v10';

export const ButtonStyle = {
	Danger: 4 satisfies DiscordButtonStyle.Danger as DiscordButtonStyle.Danger,
	Link: 5 satisfies DiscordButtonStyle.Link as DiscordButtonStyle.Link,
} as const;

export const ComponentType = {
	ActionRow:
		1 satisfies DiscordComponentType.ActionRow as DiscordComponentType.ActionRow,
	Button: 2 satisfies DiscordComponentType.Button as DiscordComponentType.Button,
} as const;

export const InteractionResponseType = {
	Pong: 1 satisfies DiscordInteractionResponseType.Pong as DiscordInteractionResponseType.Pong,
	UpdateMessage:
		7 satisfies DiscordInteractionResponseType.UpdateMessage as DiscordInteractionResponseType.UpdateMessage,
} as const;

export const InteractionType = {
	MessageComponent:
		3 satisfies DiscordInteractionType.MessageComponent as DiscordInteractionType.MessageComponent,
	Ping: 1 satisfies DiscordInteractionType.Ping as DiscordInteractionType.Ping,
} as const;
