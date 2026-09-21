import * as v from 'valibot';

export const DownloadParamsSchema = v.object({
	token: v.pipe(v.string(), v.regex(/^[a-f0-9]{32}$/)),
});

export const ArtifactMetadataSchema = v.object({
	expiresAt: v.pipe(
		v.string(),
		v.regex(/^\d+$/),
		v.transform(Number),
		v.safeInteger(),
		v.minValue(1),
	),
	issueNumber: v.optional(
		v.pipe(v.string(), v.regex(/^[1-9]\d*$/), v.transform(Number), v.safeInteger()),
	),
});

export const FactoryOriginSchema = v.pipe(
	v.string(),
	v.url(),
	v.check((value) => {
		const url = new URL(value);
		return (
			(url.protocol === 'https:' ||
				(url.protocol === 'http:' &&
					['localhost', '127.0.0.1'].includes(url.hostname))) &&
			!url.username &&
			!url.password &&
			url.pathname === '/' &&
			!url.search &&
			!url.hash
		);
	}),
);
