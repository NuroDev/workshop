import { defineConfig } from 'bumpp';

export default defineConfig({
	commit: 'chore(workspace): release v%s',
	files: [
		'packages/@nurodev/discord-rich-presence/package.json',
		'packages/@nurodev/workers-utils/package.json',
		'packages/@nurodev/workspace/package.json',
	],
});
