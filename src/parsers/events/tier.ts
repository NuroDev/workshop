import { z } from 'zod';

export const EventTierEnum = z.enum([
	'collegiate',
	'game_changers',
	'offseason',
	't3',
	'vcl',
	'vct',
]);

export type EventTier = z.infer<typeof EventTierEnum>;

export const EventTierIdMap = {
	[EventTierEnum.enum.collegiate]: '64',
	[EventTierEnum.enum.game_changers]: '63',
	[EventTierEnum.enum.offseason]: '67',
	[EventTierEnum.enum.t3]: '62',
	[EventTierEnum.enum.vcl]: '61',
	[EventTierEnum.enum.vct]: '60',
} as const;
