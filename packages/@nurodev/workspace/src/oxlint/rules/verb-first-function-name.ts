import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const VERBS = new Set([
	'add',
	'allow',
	'append',
	'apply',
	'are',
	'assert',
	'attach',
	'build',
	'call',
	'can',
	'check',
	'clear',
	'clone',
	'close',
	'collect',
	'compare',
	'compute',
	'configure',
	'connect',
	'contains',
	'convert',
	'copy',
	'count',
	'create',
	'decode',
	'define',
	'delete',
	'deny',
	'deploy',
	'derive',
	'describe',
	'detach',
	'detect',
	'did',
	'disable',
	'dispatch',
	'does',
	'download',
	'emit',
	'enable',
	'encode',
	'ends',
	'ensure',
	'escape',
	'execute',
	'expect',
	'export',
	'extract',
	'fetch',
	'fill',
	'filter',
	'find',
	'flush',
	'format',
	'generate',
	'get',
	'handle',
	'has',
	'hash',
	'hide',
	'import',
	'includes',
	'init',
	'initialize',
	'insert',
	'invoke',
	'is',
	'join',
	'list',
	'load',
	'log',
	'make',
	'map',
	'mark',
	'match',
	'matches',
	'merge',
	'migrate',
	'mount',
	'move',
	'needs',
	'normalize',
	'notify',
	'open',
	'pack',
	'parse',
	'pick',
	'prepare',
	'print',
	'process',
	'publish',
	'pull',
	'push',
	'put',
	'query',
	'read',
	'reduce',
	'refresh',
	'register',
	'reject',
	'release',
	'remove',
	'rename',
	'render',
	'replace',
	'report',
	'request',
	'require',
	'reset',
	'resolve',
	'restore',
	'retry',
	'revoke',
	'run',
	'save',
	'schedule',
	'search',
	'select',
	'send',
	'serialize',
	'serve',
	'set',
	'should',
	'show',
	'sign',
	'skip',
	'sort',
	'split',
	'start',
	'starts',
	'stop',
	'store',
	'strip',
	'subscribe',
	'sync',
	'test',
	'throw',
	'to',
	'toggle',
	'track',
	'transform',
	'trim',
	'try',
	'unwrap',
	'update',
	'upload',
	'use',
	'validate',
	'verify',
	'visit',
	'wait',
	'walk',
	'warn',
	'was',
	'will',
	'with',
	'wrap',
	'write',
]);

/**
 * Matches the first word of a camelCase name that has two or more words.
 */
const FIRST_WORD = /^[a-z]+(?=[A-Z])/u;

export const verbFirstFunctionName = defineRule({
	create: (context) => {
		function check(id: ESTree.Node | null): void {
			if (id?.type !== 'Identifier') {
				return;
			}

			const word = FIRST_WORD.exec(id.name)?.[0];
			if (word === undefined || VERBS.has(word)) {
				return;
			}

			context.report({
				data: { name: id.name, word },
				messageId: 'verbFirstFunctionName',
				node: id,
			});
		}

		return {
			FunctionDeclaration: (node): void => check(node.id),
			VariableDeclarator: (node): void => {
				if (
					node.init?.type !== 'ArrowFunctionExpression' &&
					node.init?.type !== 'FunctionExpression'
				) {
					return;
				}

				check(node.id);
			},
		};
	},
	meta: {
		docs: {
			description: `Require the camelCase name of a function to start with a verb.`,
		},
		messages: {
			verbFirstFunctionName: `Start the function name \`{{name}}\` with a verb, as in \`getUserById\`. If \`{{word}}\` is a verb, add it to \`VERBS\` in the rule.`,
		},
		type: 'suggestion',
	},
});
