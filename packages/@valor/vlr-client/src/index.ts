import { createTypeLevelClient } from 'untypeable';

import { BASE_URL, DEFAULT_HEADERS } from './constants';
import type { Router } from './router';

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

				searchParams.set(key, value);
			}
		}

		const url = new URL(resolvedPath, BASE_URL);
		url.search = searchParams.toString();

		return fetch(url, {
			headers: DEFAULT_HEADERS,
		});
	},
);
