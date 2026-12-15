import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClassBody, findMember } from '#/oxlint/utils/class.ts';
import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';
import { getPropertyName } from '#/oxlint/utils/vite-config.ts';

/**
 * The storage methods that decide what happens to the alarm. `deleteAll` also deletes it.
 */
const ALARM_METHODS = new Set(['deleteAlarm', 'deleteAll', 'setAlarm']);
const FUNCTION_TYPES = new Set([
	'ArrowFunctionExpression',
	'FunctionDeclaration',
	'FunctionExpression',
]);

/**
 * A call that matters for the alarm, of a storage method or of another member of the
 * class.
 */
interface AlarmCall {
	isOwn: boolean;
	method: string;
	node: ESTree.Node;
}

/**
 * The calls in each member of a class, by the name of the member.
 */
type Members = Map<string, Array<AlarmCall>>;

function contains(outer: ESTree.Node, inner: ESTree.Node): boolean {
	return outer.start <= inner.start && inner.end <= outer.end;
}

/**
 * Reads the list of statements that a block or a `case` holds.
 */
function getStatements(node: ESTree.Node): Array<ESTree.Node> | undefined {
	if (node.type === 'BlockStatement') {
		return node.body;
	}

	return node.type === 'SwitchCase' ? node.consequent : undefined;
}

/**
 * Reads the name of the member that a call such as `this.connect()` invokes.
 */
function getOwnMethod({ callee }: ESTree.CallExpression): string | undefined {
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'ThisExpression'
		? callee.property.name
		: undefined;
}

/**
 * Lists the calls in a member that reach one of the methods, directly or through other
 * members of the class.
 */
function listReaching(
	members: Members,
	name: string,
	methods: Set<string>,
): Array<ESTree.Node> {
	// Leaving the member out ends a cycle of members that call each other.
	const others = new Map(members);
	others.delete(name);

	return (members.get(name) ?? [])
		.filter(({ isOwn, method }) =>
			isOwn
				? listReaching(others, method, methods).length > 0
				: methods.has(method),
		)
		.map(({ node }) => node);
}

/**
 * Tells whether a call decides about the alarm before a `return` of `alarm()`.
 *
 * The calls in the block that returns count even behind a condition, because that code
 * considered the alarm. Further out, only a call that always runs counts.
 */
function isDecided(
	statement: ESTree.ReturnStatement,
	deciding: Array<ESTree.Node>,
): boolean {
	if (deciding.some((call) => contains(statement, call))) {
		return true;
	}

	let current: ESTree.Node = statement;
	while (current.parent && !FUNCTION_TYPES.has(current.type)) {
		const child = current;
		current = current.parent;

		const isDecidedHere = getStatements(current)
			?.filter(
				(earlier) =>
					earlier.start < child.start &&
					(child === statement ||
						earlier.type === 'ExpressionStatement' ||
						earlier.type === 'VariableDeclaration'),
			)
			.some((earlier) => deciding.some((call) => contains(earlier, call)));
		if (isDecidedHere) {
			return true;
		}
	}

	return false;
}

export const requireAlarmRearm = defineRule({
	create: (context) => {
		const classes = new Map<ESTree.ClassBody, Members>();
		const returns: Array<ESTree.ReturnStatement> = [];

		return {
			CallExpression: (node): void => {
				const own = getOwnMethod(node);
				const method = own ?? getStorageMethod(node);
				const body = findClassBody(node);
				const member = findMember(node);
				const name = member && 'key' in member && getPropertyName(member);
				if (!body || !name || method === undefined) {
					return;
				}

				const members: Members = classes.get(body) ?? new Map();
				const calls = members.get(name) ?? [];
				calls.push({ isOwn: own !== undefined, method, node });
				classes.set(body, members.set(name, calls));
			},
			'Program:exit': (): void => {
				for (const statement of returns) {
					const body = findClassBody(statement);
					const members = body && classes.get(body);
					if (
						members === undefined ||
						listReaching(members, 'alarm', new Set(['setAlarm'])).length ===
							0 ||
						isDecided(
							statement,
							listReaching(members, 'alarm', ALARM_METHODS),
						)
					) {
						continue;
					}

					context.report({ messageId: 'requireAlarmRearm', node: statement });
				}
			},
			ReturnStatement: (node): void => {
				let current: ESTree.Node | null = node.parent;
				while (current && !FUNCTION_TYPES.has(current.type)) {
					current = current.parent;
				}

				const member = current?.parent;
				if (
					member?.type !== 'MethodDefinition' ||
					member.static ||
					getPropertyName(member) !== 'alarm'
				) {
					return;
				}

				returns.push(node);
			},
		};
	},
	meta: {
		docs: {
			description: `Require each \`return\` of an \`alarm()\` that repeats to set or delete the alarm first, so the alarm does not stop by accident.`,
		},
		messages: {
			requireAlarmRearm: `This \`return\` leaves the Durable Object without a next alarm, and an alarm runs only once. Call \`setAlarm()\` first, or \`deleteAlarm()\` when no work is left.`,
		},
		type: 'problem',
	},
});
