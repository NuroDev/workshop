import { z } from 'zod';

export const SocialKindSchema = z.enum([
	'bluesky',
	'discord',
	'facebook',
	'github',
	'instagram',
	'linkedin',
	'mastodon',
	'other',
	'tiktok',
	'twitter',
	'youtube',
]);
export type SocialKind = z.infer<typeof SocialKindSchema>;

export const LogoKindSchema = z.enum(['icon', 'logo', 'mark', 'symbol']);
export type LogoKind = z.infer<typeof LogoKindSchema>;

export const LogoFormatSchema = z.enum(['ico', 'jpg', 'png', 'svg', 'webp']);
export type LogoFormat = z.infer<typeof LogoFormatSchema>;

export const QualitySchema = z.enum(['high', 'low', 'medium']);
export type Quality = z.infer<typeof QualitySchema>;

// How an extraction row was produced — the pipeline that actually ran. Used
// in the D1 `extractions.source` audit column. Distinct from
// {@link BrandResponseSourceSchema} below, which records whether a *response*
// was served from cache or freshly extracted.
export const EXTRACTION_METHODS = ['render', 'static'] as const;
export const ExtractionMethodSchema = z.enum(EXTRACTION_METHODS);
export type ExtractionMethod = z.infer<typeof ExtractionMethodSchema>;

// Whether a `BrandResponse` was served from the hot cache or just extracted.
// Persisted as a response field only; the D1 audit log never records `cache`
// because a cache hit doesn't produce an extraction row.
export const BRAND_RESPONSE_SOURCES = ['cache', 'fresh'] as const;
export const BrandResponseSourceSchema = z.enum(BRAND_RESPONSE_SOURCES);
export type BrandResponseSource = z.infer<typeof BrandResponseSourceSchema>;

export const BrandAssetSchema = z.object({
	format: LogoFormatSchema,
	height: z.number().int().positive().nullable(),
	kind: LogoKindSchema,
	sourceUrl: z.string().url(),
	theme: z.enum(['dark', 'light']).nullable(),
	url: z.string().url(),
	width: z.number().int().positive().nullable(),
});
export type BrandAsset = z.infer<typeof BrandAssetSchema>;

export const BrandSocialSchema = z.object({
	handle: z.string().nullable(),
	kind: SocialKindSchema,
	url: z.string().url(),
});
export type BrandSocial = z.infer<typeof BrandSocialSchema>;

export const BrandColorsSchema = z.object({
	palette: z.array(
		z.object({
			hex: z.string().regex(/^#[\da-f]{6}$/i),
			population: z.number().min(0).max(1),
		}),
	),
	primary: z
		.string()
		.regex(/^#[\da-f]{6}$/i)
		.nullable(),
	themeColor: z
		.string()
		.regex(/^#[\da-f]{6}$/i)
		.nullable(),
});
export type BrandColors = z.infer<typeof BrandColorsSchema>;

export const BrandResponseSchema = z.object({
	colors: BrandColorsSchema,
	description: z.string().nullable(),
	domain: z.string(),
	extractedAt: z.string().datetime(),
	fonts: z.array(
		z.object({
			family: z.string(),
			source: z.enum(['google', 'self-hosted', 'unknown']),
		}),
	),
	logos: z.array(BrandAssetSchema),
	name: z.string().nullable(),
	quality: QualitySchema,
	socials: z.array(BrandSocialSchema),
	source: BrandResponseSourceSchema,
});
export type BrandResponse = z.infer<typeof BrandResponseSchema>;

export interface LogoCandidate {
	format: LogoFormat | null;
	height: number | null;
	kind: LogoKind;
	sizesHint: string | null;
	sourceUrl: string;
	width: number | null;
}

export interface ExtractedBrand {
	description: string | null;
	logos: Array<LogoCandidate>;
	name: string | null;
	socials: Array<BrandSocial>;
	themeColor: string | null;
}
