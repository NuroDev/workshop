import { defineRule } from 'vite-plus/lint/plugins';

type Options = Record<'suffixes', Array<Record<'folder' | 'suffix', string>>>;

const PATH_SEPARATOR = /[\\/]/u;
const EXTENSION = /\.[^.]+$/u;

export const requireFileSuffix = defineRule({
	create: (context) => {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [{ suffixes }] = context.options as [Options];
		const suffixByFolder = new Map(
			suffixes.map(({ folder, suffix }) => [folder, suffix]),
		);

		return {
			Program: (node): void => {
				const folders = context.filename.split(PATH_SEPARATOR).slice(0, -1);
				// The nearest folder with a convention decides the suffix.
				const folder = folders.findLast((segment) => suffixByFolder.has(segment));
				if (folder === undefined) return;

				const suffix = suffixByFolder.get(folder);
				if (context.filename.replace(EXTENSION, '').endsWith(`.${suffix}`))
					return;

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
						description: `Folder names, each with the suffix that every file under a folder of that name must end in, before the extension.`,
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
