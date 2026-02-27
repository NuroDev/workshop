/**
 * Maps VLR.gg region abbreviation codes to their full display names.
 */
export const REGION_MAP = {
	apac: 'Asia Pacific' as const,
	br: 'Brazil' as const,
	cn: 'China' as const,
	eu: 'Europe' as const,
	gc: 'Game Changers' as const,
	jp: 'Japan' as const,
	kr: 'Korea' as const,
	la: 'Latin America' as const,
	las: 'Latin America South' as const,
	latam: 'Latin America' as const,
	mena: 'Middle East & North Africa' as const,
	na: 'North America' as const,
	oce: 'Oceania' as const,
	sea: 'Southeast Asia' as const,
} satisfies Record<string, string>;
