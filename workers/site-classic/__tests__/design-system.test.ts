import { glob, readFile } from 'node:fs/promises';

import { describe, it } from 'vite-plus/test';

// These draw in fixed colours on purpose. The effects are decoration, and the renderer of
// the Open Graph images has a palette of its own.
const EXEMPT = new Set([
	'src/components/confetti.tsx',
	'src/components/meteors.tsx',
	'src/pages/[...page]/og.png.ts',
]);
const PALETTE_CLASS =
	/(?:\bdark:[\w:[\]/.-]+|\b(?:accent|bg|border|caret|decoration|divide|fill|from|outline|ring|shadow|stroke|text|to|via)-(?:amber|black|blue|cyan|emerald|fuchsia|gray|green|indigo|lime|neutral|orange|pink|primary|purple|red|rose|sky|slate|stone|teal|violet|white|yellow|zinc)\b(?:-\d+)?)/gu;
const ROOT = new URL('../', import.meta.url);

const paths = await Array.fromAsync(
	glob(
		['src/{components,layouts,pages}/**/*.{astro,ts,tsx}', 'src/styles/markdown.css'],
		{
			cwd: ROOT,
		},
	),
);
const files = paths
	.filter((path) => !EXEMPT.has(path))
	.toSorted()
	.map((path) => ({
		path,
	}));

describe('the design system', () => {
	it('finds the files that it checks', ({ expect }) => {
		expect(files).not.toEqual([]);
	});

	it.for(files)(
		'$path names a token, not a palette colour or a `dark:` variant',
		async ({ path }, { expect }) => {
			const source = await readFile(new URL(path, ROOT), 'utf8');
			expect(source.match(PALETTE_CLASS) ?? []).toEqual([]);
		},
	);
});
