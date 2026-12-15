import { readFileSync } from 'node:fs';

import { findBinding } from '#/oxlint/utils/declaration.ts';
import type { Module } from '#/oxlint/utils/declaration.ts';
import { parseStatements } from '#/oxlint/utils/module-graph.ts';

type LocalDeclaration = Extract<
	NonNullable<ReturnType<typeof findBinding>>,
	{ kind: 'local' }
>;
type DeclaredNode = LocalDeclaration['node'];
type Class = Extract<DeclaredNode, { type: 'ClassDeclaration' | 'ClassExpression' }>;

/**
 * A file with its text, which holds the comments.
 */
interface SourceModule extends Module {
	text: string;
}

interface ClassSource {
	node: Class;
	owner: SourceModule;
}

function readModule(file: URL): SourceModule {
	const text = readFileSync(file, 'utf8');
	return { file, statements: parseStatements(file, text), text };
}

/**
 * Finds the class that a function creates, which its last statement returns.
 */
function getCreatedClass(node: DeclaredNode): DeclaredNode | undefined {
	if (node.type !== 'FunctionDeclaration') {
		return undefined;
	}

	const last = node.body?.body.at(-1);
	return last?.type === 'ReturnStatement' ? (last.argument ?? undefined) : undefined;
}

/**
 * Finds the class that an expression stands for, which is a class, the name of one, or a
 * call of a function that creates one.
 */
function findClass(
	expression: DeclaredNode,
	owner: SourceModule,
): ClassSource | undefined {
	if (expression.type === 'ClassDeclaration' || expression.type === 'ClassExpression') {
		return { node: expression, owner };
	}

	const isCall = expression.type === 'CallExpression';
	const reference = isCall ? expression.callee : expression;
	return reference.type === 'Identifier'
		? findNamedClass(reference.name, owner, isCall)
		: undefined;
}

function findNamedClass(
	name: string,
	user: SourceModule,
	isCall: boolean,
): ClassSource | undefined {
	const declaration = findBinding(name, user);
	if (declaration?.kind !== 'local') {
		return undefined;
	}

	const { file } = declaration;
	const node = isCall ? getCreatedClass(declaration.node) : declaration.node;
	const owner = file.href === user.file.href ? user : readModule(file);
	return node && findClass(node, owner);
}

/**
 * Lists the members of a class whose JSDoc comment contains a text.
 */
function listMarkedMembers({ node, owner }: ClassSource, mark: string): Array<string> {
	const { text } = owner;

	return node.body.body.flatMap((member) => {
		if (!('key' in member) || member.key.type !== 'Identifier') {
			return [];
		}

		const before = text.slice(0, member.start).trimEnd();
		const comment = before.endsWith('*/')
			? before.slice(before.lastIndexOf('/**'))
			: '';
		return comment.includes(mark) ? [member.key.name] : [];
	});
}

/**
 * Lists the members that a class inherits from the classes of this repository, and whose
 * JSDoc comment contains a text.
 *
 * @param superclass The name after `extends`, and whether a call of it creates the class
 * @param user The file that extends the class
 * @param mark The text to look for
 * @returns The names of the members
 */
export function listInheritedMembers(
	superclass: { isCall: boolean; name: string },
	user: SourceModule,
	mark: string,
): Set<string> {
	const members = new Set<string>();
	const seen = new Set<string>();

	let current = findNamedClass(superclass.name, user, superclass.isCall);
	while (current) {
		const key = `${current.owner.file.href} ${current.node.start}`;
		if (seen.has(key)) {
			break;
		}

		seen.add(key);
		for (const name of listMarkedMembers(current, mark)) {
			members.add(name);
		}

		const { node, owner }: ClassSource = current;
		current = node.superClass ? findClass(node.superClass, owner) : undefined;
	}

	return members;
}
