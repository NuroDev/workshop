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

export const ExtractionSourceSchema = z.enum(['cache', 'fresh', 'render', 'static']);
export type ExtractionSource = z.infer<typeof ExtractionSourceSchema>;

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
	source: z.enum(['cache', 'fresh']),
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
