import { GatewayIntentBits } from 'discord-api-types/v10';

export const DISCORD_API_GATEWAY_URL = 'https://discord.com/api/gateway';

export const DEFAULT_GATEWAY_ENDPOINT = 'wss://gateway.discord.gg/?v=10&encoding=json';

export const GATEWAY_INTENTS =
	GatewayIntentBits.Guilds |
	GatewayIntentBits.GuildMembers |
	GatewayIntentBits.GuildPresences;
