import { defineRule } from 'vite-plus/lint/plugins';

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/u;
const TESTS_FOLDER = /(?:^|[\\/])__tests__[\\/]/u;

export const requireTestsFolder = defineRule({
	create: (context) => {
		if (!TEST_FILE.test(context.filename) || TESTS_FOLDER.test(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				context.report({ messageId: 'requireTestsFolder', node });
			},
		};
	},
	meta: {
		docs: {
			description: `Require a test file to live in a \`__tests__\` folder.`,
		},
		messages: {
			requireTestsFolder: `Move this test into the \`__tests__\` folder of its workspace, which the test tsconfig and the root test project cover.`,
		},
		type: 'problem',
	},
});
