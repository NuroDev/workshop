import { defineConfig } from 'tsdown';

export default defineConfig({
	clean: true,
	dts: true,
	entry: {
		index: 'src/index.ts',
		'parsers/events/index': 'src/parsers/events.ts',
		'parsers/matches/index': 'src/parsers/matches/index.ts',
		'parsers/news/index': 'src/parsers/news.ts',
		'types/index': 'src/types.ts',
	},
	format: 'esm',
});
