/**
 * Calls whose result changes between a Workflow run and its replay.
 */
const NONDETERMINISTIC = new Map([
	['Date()', 'returns a new time on every replay'],
	['Date.now()', 'returns a new time on every replay'],
	['new Date()', 'returns a new time on every replay'],
	['Math.random()', 'returns a new number on every replay'],
	['crypto.randomUUID()', 'returns a new id on every replay'],
	['crypto.getRandomValues()', 'returns new bytes on every replay'],
	['performance.now()', 'returns a new time on every replay'],
	['fetch()', 'sends the request again on every replay'],
]);

const GLOBAL_OBJECTS = new Set(['globalThis', 'self']);

const WORKFLOWS_MODULE = 'cloudflare:workers';

// `globalThis.crypto.randomUUID` and `crypto.randomUUID` both give `crypto.randomUUID`.
function calleeName(callee) {
	const parts = [];
	let current = callee;
	while (
		current.type === 'MemberExpression' &&
		!current.computed &&
		current.property.type === 'Identifier'
	) {
		parts.unshift(current.property.name);
		current = current.object;
	}
	if (current.type !== 'Identifier') return null;
	if (!GLOBAL_OBJECTS.has(current.name) || parts.length === 0)
		parts.unshift(current.name);
	return parts.join('.');
}

function isFunction(node) {
	return (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression' ||
		node.type === 'FunctionDeclaration'
	);
}

// `step.do(name, [config], callback)`: the callback runs once and is persisted.
function isStepCallback(fn) {
	const call = fn.parent;
	return (
		call?.type === 'CallExpression' &&
		call.arguments.at(-1) === fn &&
		call.callee.type === 'MemberExpression' &&
		!call.callee.computed &&
		call.callee.property.type === 'Identifier' &&
		call.callee.property.name === 'do'
	);
}

// Local names for `WorkflowEntrypoint` and `WorkflowStep`, including aliases
// and `cloudflare:workers` namespace imports.
function workflowImports(program) {
	const imports = { locals: new Map(), namespaces: new Set() };
	for (const statement of program.body) {
		if (
			statement.type !== 'ImportDeclaration' ||
			statement.source.value !== WORKFLOWS_MODULE
		)
			continue;
		for (const specifier of statement.specifiers) {
			if (specifier.type === 'ImportNamespaceSpecifier')
				imports.namespaces.add(specifier.local.name);
			if (specifier.type !== 'ImportSpecifier') continue;
			const name =
				specifier.imported.type === 'Identifier'
					? specifier.imported.name
					: specifier.imported.value;
			if (name === 'WorkflowEntrypoint' || name === 'WorkflowStep')
				imports.locals.set(specifier.local.name, name);
		}
	}
	return imports;
}

function qualifiedParts(node) {
	if (node.type === 'MemberExpression') return [node.object, node.property];
	if (node.type === 'TSQualifiedName') return [node.left, node.right];
	return [];
}

function namesImport(imports, node, exported) {
	if (node.type === 'Identifier') return imports.locals.get(node.name) === exported;
	const [left, right] = qualifiedParts(node);
	return (
		left?.type === 'Identifier' &&
		imports.namespaces.has(left.name) &&
		right.type === 'Identifier' &&
		right.name === exported
	);
}

/** @type {import('vite-plus/lint/plugins').Plugin} */
const plugin = {
	meta: {
		name: 'workflows',
	},
	rules: {
		/**
		 * Cloudflare Workflows replay `run()` from the top after every sleep and
		 * eviction, serving finished steps from storage. Anything nondeterministic
		 * outside a `step.do` callback differs on the replay (fbcfefca).
		 *
		 * Replayed code is a `WorkflowEntrypoint` subclass's `run` method, and any
		 * function that takes the step, as a parameter typed `WorkflowStep` or
		 * named `step`. The rule only runs in modules that import
		 * `WorkflowEntrypoint` or `WorkflowStep` from `cloudflare:workers`.
		 */
		'deterministic-replay': {
			create(context) {
				const imports = workflowImports(context.sourceCode.ast);
				if (imports.locals.size === 0 && imports.namespaces.size === 0) return {};

				function isWorkflowClass(node) {
					return (
						(node?.type === 'ClassDeclaration' ||
							node?.type === 'ClassExpression') &&
						node.superClass !== null &&
						namesImport(imports, node.superClass, 'WorkflowEntrypoint')
					);
				}

				function isRunMethod(fn) {
					const method = fn.parent;
					return (
						method?.type === 'MethodDefinition' &&
						!method.computed &&
						!method.static &&
						method.key.type === 'Identifier' &&
						method.key.name === 'run' &&
						isWorkflowClass(method.parent.parent)
					);
				}

				function takesStep(param) {
					const target =
						param.type === 'AssignmentPattern' ? param.left : param;
					if (target.type === 'ObjectPattern')
						return target.properties.some(
							(property) =>
								property.type === 'Property' &&
								property.value.type === 'Identifier' &&
								property.value.name === 'step',
						);
					if (target.type !== 'Identifier') return false;
					const type = target.typeAnnotation?.typeAnnotation;
					if (!type) return target.name === 'step';
					return (
						type.type === 'TSTypeReference' &&
						namesImport(imports, type.typeName, 'WorkflowStep')
					);
				}

				function isReplayedCode(node) {
					for (let current = node.parent; current; current = current.parent) {
						if (!isFunction(current)) continue;
						if (isStepCallback(current)) return false;
						if (isRunMethod(current) || current.params.some(takesStep))
							return true;
					}
					return false;
				}

				function check(node, name) {
					const effect = NONDETERMINISTIC.get(name);
					if (!effect || !isReplayedCode(node)) return;
					context.report({
						message: `\`${name}\` outside \`step.do\` ${effect}. Call it inside a \`step.do\` callback and use the step's result.`,
						node,
					});
				}

				return {
					CallExpression(node) {
						check(node, `${calleeName(node.callee)}()`);
					},
					NewExpression(node) {
						if (
							calleeName(node.callee) === 'Date' &&
							node.arguments.length === 0
						)
							check(node, 'new Date()');
					},
				};
			},
		},
	},
};

export default plugin;
