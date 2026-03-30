import { createTypeLevelClient } from 'untypeable';

import {
	BASE_URL,
	DEFAULT_HEADERS,
	EVENT_REGION_CODES,
	EVENT_TIER_CODES,
} from './constants';
import type { Router } from './router';

const PARAM_CODE_MAP: Record<string, Record<string, string>> = {
	region: EVENT_REGION_CODES,
	tier: EVENT_TIER_CODES,
};

export const client = createTypeLevelClient<Router>(
	(path, input: Record<string, string>) => {
		let resolvedPath: string = path;

		const searchParams = new URLSearchParams();
		if (input) {
			for (const [key, value] of Object.entries(input)) {
				const paramPlaceholder = `:${key}`;
				if (resolvedPath.includes(paramPlaceholder)) {
					resolvedPath = resolvedPath.replace(
						paramPlaceholder,
						encodeURIComponent(value),
					);
					continue;
				}

				if (value === undefined) continue;

				const resolved = PARAM_CODE_MAP[key]?.[value] ?? value;
				searchParams.set(key, resolved);
			}
		}

		const url = new URL(resolvedPath, BASE_URL);
		url.search = searchParams.toString();

		return fetch(url, {
			headers: DEFAULT_HEADERS,
		});
	},
);
