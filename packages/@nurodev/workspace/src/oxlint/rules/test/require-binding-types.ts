import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findTestOptions, parseBeside } from '#/oxlint/utils/cloudflare-test.ts';
import { findConfigObject } from '#/oxlint/utils/vite-config.ts';

type ObjectProperty = Extract<ESTree.ObjectPropertyKind, { type: 'Property' }>;

/**
 * The names that an object literal or an interface sets. `isComplete` is `false` when it
 * may also set a name that the file does not show, such as through a spread.
 */
interface Names<Member> {
	isComplete: boolean;
	members: Map<string, Member>;
}

const WORKER_CONFIG = './cloudflare.config.ts';
const ENV_TYPES = './__tests__/env.d.ts';

// Each of these maps the name of a binding to its value.
const BINDING_OPTIONS = new Set([
	'analyticsEngineDatasets',
	'bindings',
	'd1Databases',
	'durableObjects',
	'hyperdrives',
	'kvNamespaces',
	'pipelines',
	'queueProducers',
	'r2Buckets',
	'ratelimits',
	'secretsStoreSecrets',
	'serviceBindings',
	'vectorize',
	'workerLoaders',
	'workflows',
]);

// None of these binds a name. An option in neither list might.
const OTHER_OPTIONS = new Set([
	'cacheAPI',
	'compatibilityDate',
	'compatibilityFlags',
	'modulesRules',
	'name',
	'outboundService',
	'queueConsumers',
	'workers',
]);

function getName(key: ESTree.PropertyKey): string | null {
	if (key.type === 'Identifier') return key.name;
	return key.type === 'Literal' && typeof key.value === 'string' ? key.value : null;
}

function parseProgram(config: string, path: string): ESTree.Program | null {
	const program = parseBeside(config, path)?.program;
	// oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The parser builds the same tree that Oxlint does, without `loc` and `parent`, which nothing here reads.
	return program ? (program as unknown as ESTree.Program) : null;
}

function readObject(value: ESTree.Node): Names<ObjectProperty> {
	const properties = value.type === 'ObjectExpression' ? value.properties : null;
	const members = new Map<string, ObjectProperty>();

	for (const property of properties ?? []) {
		if (property.type !== 'Property' || property.computed) continue;

		const name = getName(property.key);
		if (name !== null) {
			members.set(name, property);
		}
	}

	return {
		isComplete: members.size === properties?.length,
		members,
	};
}

function readNested(object: Names<ObjectProperty>, name: string): Names<ObjectProperty> {
	const value = object.members.get(name)?.value;
	if (value) return readObject(value);

	return {
		isComplete: object.isComplete,
		members: new Map(),
	};
}

function readBindings(options: ESTree.ObjectExpression): Names<ObjectProperty> {
	const miniflare = readNested(readObject(options), 'miniflare');
	const members = new Map<string, ObjectProperty>();
	let { isComplete } = miniflare;

	for (const [option, { value }] of miniflare.members) {
		if (OTHER_OPTIONS.has(option)) continue;
		if (!BINDING_OPTIONS.has(option)) {
			isComplete = false;
			continue;
		}

		const bindings = readObject(value);
		isComplete &&= bindings.isComplete;
		for (const [name, property] of bindings.members) {
			members.set(name, property);
		}
	}

	return {
		isComplete,
		members,
	};
}

/**
 * Reads the bindings that the tests take from the config of the Worker, whose types are
 * generated. Returns `null` when it cannot tell them all.
 */
function readWorkerBindings(
	filename: string,
	options: ESTree.ObjectExpression,
): Map<string, ObjectProperty> | null {
	const { isComplete, members } = readObject(options);
	if (!isComplete || members.has('wrangler')) return null;

	const config = members.get('config')?.value;
	if (!config) return new Map();
	if (config.type !== 'Literal' || config.value !== true) return null;

	const program = parseProgram(filename, WORKER_CONFIG);
	const workerConfig = program && findConfigObject(program);
	if (!workerConfig) return null;

	const worker = readNested(readObject(workerConfig), 'worker');
	const env = readNested(worker, 'env');
	return env.isComplete ? env.members : null;
}

function isEnvInterface(
	statement: ESTree.Node,
): statement is ESTree.TSInterfaceDeclaration {
	return statement.type === 'TSInterfaceDeclaration' && statement.id.name === 'Env';
}

function listEnvInterfaces(
	statements: ReadonlyArray<ESTree.Statement>,
): Array<ESTree.TSInterfaceDeclaration> {
	return statements.flatMap((statement) => {
		if (statement.type !== 'TSModuleDeclaration' || !statement.body) return [];
		if (statement.global) return listEnvInterfaces(statement.body.body);
		if (statement.id.type !== 'Identifier' || statement.id.name !== 'Cloudflare') {
			return [];
		}

		return statement.body.body.filter(isEnvInterface);
	});
}

function readEnvTypes(filename: string): Names<ESTree.TSPropertySignature> {
	const program = parseProgram(filename, ENV_TYPES);
	const interfaces = listEnvInterfaces(program?.body ?? []);
	const signatures = interfaces.flatMap(({ body }) => body.body);
	const members = new Map<string, ESTree.TSPropertySignature>();

	for (const signature of signatures) {
		if (signature.type !== 'TSPropertySignature' || signature.computed) continue;

		const name = getName(signature.key);
		if (name !== null) {
			members.set(name, signature);
		}
	}

	return {
		isComplete:
			interfaces.length > 0 &&
			interfaces.every((declaration) => declaration.extends.length === 0) &&
			members.size === signatures.length,
		members,
	};
}

export const requireBindingTypes = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const options = findTestOptions(node);
			const inherited = options && readWorkerBindings(context.filename, options);
			if (!inherited) return;

			const bindings = readBindings(options);
			const types = readEnvTypes(context.filename);

			for (const [name, property] of types.isComplete ? bindings.members : []) {
				if (types.members.has(name) || inherited.has(name)) continue;

				context.report({
					data: {
						name,
					},
					messageId: 'missingType',
					node: property,
				});
			}

			for (const [name, { optional }] of bindings.isComplete ? types.members : []) {
				if (optional || bindings.members.has(name) || inherited.has(name)) {
					continue;
				}

				context.report({
					data: {
						name,
					},
					messageId: 'missingBinding',
					node: node.callee,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the bindings that \`cloudflareTest\` sets under \`miniflare\` and the names that \`Cloudflare.Env\` declares in \`__tests__/env.d.ts\` to be the same.`,
		},
		messages: {
			missingBinding: `Bind \`{{name}}\` under \`miniflare\`, or remove it from \`__tests__/env.d.ts\`. Its type promises the tests a value that is \`undefined\` when they run.`,
			missingType: `Declare \`{{name}}\` on \`Cloudflare.Env\` in \`__tests__/env.d.ts\`, so the tests that read this binding know its type.`,
		},
		type: 'problem',
	},
});
