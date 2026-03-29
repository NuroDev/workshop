export const BASE_URL = 'https://www.vlr.gg';

export const DEFAULT_HEADERS = {
	Accept: 'text/html,application/xhtml+xml',
	'Accept-Language': 'en-US,en;q=0.9',
	'User-Agent': 'Mozilla/5.0 (compatible; Valor API/1.0; +https://github.com/valor-gg)',
} satisfies HeadersInit;

/**
 * Maps VLR.gg event filter region names to their numeric query param codes.
 */
export const EVENT_REGION_CODES = {
	ALL: 'all',
	AMERICAS: '26',
	CHINA: '24',
	EMEA: '27',
	PACIFIC: '28',
} as const;

export type EventRegionFilter = keyof typeof EVENT_REGION_CODES;

/**
 * Maps `EventTier` names to their VLR.gg numeric query param codes.
 */
export const EVENT_TIER_CODES = {
	ALL: 'all',
	COLLEGIATE: '64',
	GAME_CHANGERS: '63',
	OFFSEASON: '67',
	T3: '62',
	VCL: '61',
	VCT: '60',
} as const;

export type EventTierFilter = keyof typeof EVENT_TIER_CODES;
