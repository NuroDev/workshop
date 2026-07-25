export const BASE_URL = 'https://www.vlr.gg';

// The UA contact must stay real and reachable so VLR.gg can identify the
// operator and get in touch instead of silently blocking the scraper.
export const DEFAULT_HEADERS = {
	Accept: 'text/html,application/xhtml+xml',
	'Accept-Language': 'en-US,en;q=0.9',
	'User-Agent':
		'Mozilla/5.0 (compatible; valor/1.0; +https://github.com/NuroDev/valor)',
} satisfies HeadersInit;

/**
 * Maps VLR.gg event filter region names to their numeric query param codes.
 */
export const EVENT_REGION_CODES = {
	all: 'all',
	americas: '26',
	china: '24',
	emea: '27',
	pacific: '28',
} as const;

export type EventRegion = keyof typeof EVENT_REGION_CODES;

/**
 * Maps `EventTier` names to their VLR.gg numeric query param codes.
 */
export const EVENT_TIER_CODES = {
	all: 'all',
	collegiate: '64',
	game_changers: '63',
	offseason: '67',
	t3: '62',
	vcl: '61',
	vct: '60',
} as const;

export type EventTier = keyof typeof EVENT_TIER_CODES;
