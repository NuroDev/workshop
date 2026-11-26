/**
 * Calls whose result changes between a Workflow run and its replay.
 */
const NONDETERMINISTIC = new Map([
	['Date.now()', 'returns a new time on every replay'],
	['new Date()', 'returns a new time on every replay'],
	['Math.random()', 'returns a new number on every replay'],
	['crypto.randomUUID()', 'returns a new id on every replay'],
	['crypto.getRandomValues()', 'returns new bytes on every replay'],
	['performance.now()', 'returns a new time on every replay'],
	['fetch()', 'sends the request again on every replay'],
]);

function calleeName(callee) {
	if (callee.type === 'Identifier') return callee.name;
	if (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier'
	)
		return `${callee.object.name}.${callee.property.name}`;
	return null;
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

function bindsStep(param) {
	const target = param.type === 'AssignmentPattern' ? param.left : param;
	if (target.type === 'Identifier') return target.name === 'step';
	if (target.type === 'ObjectPattern')
		return target.properties.some(
			(property) =>
				property.type === 'Property' &&
				property.value.type === 'Identifier' &&
				property.value.name === 'step',
		);
	return false;
}

// Code is replayed when it runs in a function that drives a `step`, unless it
// sits inside a `step.do` callback.
function isReplayedCode(node) {
	for (let current = node.parent; current; current = current.parent) {
		if (!isFunction(current)) continue;
		if (isStepCallback(current)) return false;
		if (current.params.some(bindsStep)) return true;
	}
	return false;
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
		 */
		'deterministic-replay': {
			create(context) {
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
