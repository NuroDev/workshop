/**
 * The `discord-api-types/v10` enum members this Worker reads at runtime.
 *
 * `discord-api-types` ships CommonJS, so importing any value from it bundles the whole
 * package. Mirroring the few members used keeps it a type-only dependency. Each value is
 * typed as the real enum member, and a test checks it against the enum.
 */
/* oxlint-disable typescript/no-unsafe-enum-assignment -- Mirrors enum members by value; `__tests__/lib/discord-enums.test.ts` checks them. */
import type {
	ButtonStyle as DiscordButtonStyle,
	ComponentType as DiscordComponentType,
	InteractionResponseType as DiscordInteractionResponseType,
	InteractionType as DiscordInteractionType,
} from 'discord-api-types/v10';

export const ButtonStyle = {
	Danger: 4 as DiscordButtonStyle.Danger,
	Link: 5 as DiscordButtonStyle.Link,
} as const;

export const ComponentType = {
	ActionRow: 1 as DiscordComponentType.ActionRow,
	Button: 2 as DiscordComponentType.Button,
} as const;

export const InteractionResponseType = {
	Pong: 1 as DiscordInteractionResponseType.Pong,
	UpdateMessage: 7 as DiscordInteractionResponseType.UpdateMessage,
} as const;

export const InteractionType = {
	MessageComponent: 3 as DiscordInteractionType.MessageComponent,
	Ping: 1 as DiscordInteractionType.Ping,
} as const;
