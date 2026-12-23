import { defineRule } from 'vite-plus/lint/plugins';

type Options = Record<'suffixes', Array<Record<'folder' | 'suffix', string>>>;

const BACKSLASH = /\\/gu;
const EXTENSION = /\.[^.]+$/u;

function findFolderEnd(directory: string, folder: string): number {
	const start = directory.lastIndexOf(`/${folder}/`);
	return start === -1 ? -1 : start + folder.length;
}

export const requireFileSuffix = defineRule({
	create: (context) => {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [{ suffixes }] = context.options as [Options];

		return {
			Program: (node): void => {
				const path = context.filename.replaceAll(BACKSLASH, '/');
				const directory = `/${path.slice(0, path.lastIndexOf('/') + 1)}`;
				// The nearest folder with a convention decides the suffix.
				const match = suffixes
					.map((entry) => ({
						end: findFolderEnd(directory, entry.folder),
						entry,
					}))
					.filter(({ end }) => end !== -1)
					.toSorted((a, b) => b.end - a.end)
					.at(0);
				if (match === undefined) return;

				const { folder, suffix } = match.entry;
				if (path.replace(EXTENSION, '').endsWith(`.${suffix}`)) return;

				context.report({
					data: {
						folder,
						suffix,
					},
					messageId: 'requireFileSuffix',
					node,
				});
			},
		};
	},
	meta: {
		defaultOptions: [
			{
				suffixes: [],
			},
		],
		docs: {
			description: `Require a file in a named folder to end in that folder's suffix, such as \`schemas/user.schema.ts\`, so a file's name says what kind of module it is.`,
		},
		messages: {
			requireFileSuffix: `Rename this file to end in \`.{{suffix}}\` before its extension. Every file in a \`{{folder}}\` folder does.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					suffixes: {
						description: `Folders, each with the suffix that every file under it must end in, before the extension. A folder may name nested folders, as in \`src/workers\`, to match only that run of folders.`,
						items: {
							additionalProperties: false,
							properties: {
								folder: {
									type: 'string',
								},
								suffix: {
									type: 'string',
								},
							},
							required: ['folder', 'suffix'],
							type: 'object',
						},
						type: 'array',
					},
				},
				type: 'object',
			},
		],
		type: 'suggestion',
	},
});
