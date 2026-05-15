import type { BrandSocial } from '~/lib/types';

import { classifySocial } from './socials';

export interface JsonLdResult {
	description: string | null;
	logoUrl: string | null;
	name: string | null;
	socials: Array<BrandSocial>;
}

/**
 * Pull `Organization` / `WebSite` schema.org metadata from `<script
 * type="application/ld+json">` blocks. Best-effort — any malformed JSON or
 * unfamiliar shape is silently ignored.
 */
export function extractJsonLd(html: string, baseUrl: string): JsonLdResult {
	const result: JsonLdResult = {
		description: null,
		logoUrl: null,
		name: null,
		socials: [],
	};

	const blocks = html.matchAll(
		/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
	);

	const seen = new Set<string>();
	for (const block of blocks) {
		const raw = block[1];
		if (!raw) continue;

		let parsed: unknown;
		try {
			parsed = JSON.parse(raw.trim());
		} catch {
			continue;
		}

		for (const node of flatten(parsed)) {
			if (!isObject(node)) continue;
			const type = normaliseType(node['@type']);
			if (!type.has('Organization') && !type.has('WebSite') && !type.has('Brand')) {
				continue;
			}

			if (!result.name && typeof node.name === 'string') {
				result.name = node.name.trim();
			}

			if (!result.description && typeof node.description === 'string') {
				result.description = node.description.trim();
			}

			if (!result.logoUrl) {
				const logo = node.logo;
				if (typeof logo === 'string') {
					result.logoUrl = absolute(baseUrl, logo);
				} else if (isObject(logo) && typeof logo.url === 'string') {
					result.logoUrl = absolute(baseUrl, logo.url);
				}
			}

			const sameAs = node.sameAs;
			const links = Array.isArray(sameAs)
				? sameAs
				: typeof sameAs === 'string'
					? [sameAs]
					: [];

			for (const link of links) {
				if (typeof link !== 'string') continue;
				const classified = classifySocial(link);
				if (!classified) continue;
				if (seen.has(classified.kind)) continue;
				seen.add(classified.kind);
				result.socials.push(classified);
			}
		}
	}

	return result;
}

function* flatten(value: unknown): Generator<unknown> {
	if (Array.isArray(value)) {
		for (const item of value) yield* flatten(item);
		return;
	}

	if (isObject(value)) {
		yield value;
		const graph = value['@graph'];
		if (Array.isArray(graph)) {
			for (const item of graph) yield* flatten(item);
		}
	}
}

function normaliseType(value: unknown): Set<string> {
	if (typeof value === 'string') {
		return new Set([value]);
	}
	if (Array.isArray(value)) {
		return new Set(value.filter((v): v is string => typeof v === 'string'));
	}
	return new Set();
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function absolute(base: string, href: string): string | null {
	try {
		return new URL(href, base).toString();
	} catch {
		return null;
	}
}
