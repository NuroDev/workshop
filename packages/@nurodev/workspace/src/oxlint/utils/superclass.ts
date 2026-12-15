import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import type { ESTree } from 'vite-plus/lint/plugins';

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

/**
 * A class of this repository, and the file that declares it.
 */
export interface ClassSource {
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
 * Reads the name after `extends`, and whether the class calls it.
 *
 * @param node Class to read
 * @returns The name, or `undefined` for a class without a parent and for a parent that is
 *   not a plain name
 */
export function getSuperclass(
	node: Class | ESTree.Class,
): { isCall: boolean; name: string } | undefined {
	const { superClass } = node;
	const isCall = superClass?.type === 'CallExpression';
	const reference = isCall ? superClass.callee : superClass;

	return reference?.type === 'Identifier'
		? { isCall, name: reference.name }
		: undefined;
}

/**
 * Lists the classes of this repository that a class inherits from, nearest first. The
 * list ends at a class of an npm package or of the runtime.
 *
 * @param node Class to start from
 * @param filename Absolute path of the file that declares the class
 * @param text Text of that file
 * @returns The parent classes
 */
export function listSuperclasses(
	node: ESTree.Class,
	filename: string,
	text: string,
): Array<ClassSource> {
	const superclass = getSuperclass(node);
	if (superclass === undefined) {
		return [];
	}

	const file = pathToFileURL(filename);
	const user = { file, statements: parseStatements(file, text), text };
	const superclasses: Array<ClassSource> = [];
	const seen = new Set<string>();

	let current = findNamedClass(superclass.name, user, superclass.isCall);
	while (current) {
		const key = `${current.owner.file.href} ${current.node.start}`;
		if (seen.has(key)) {
			break;
		}

		seen.add(key);
		superclasses.push(current);

		const { node: parent, owner }: ClassSource = current;
		current = parent.superClass ? findClass(parent.superClass, owner) : undefined;
	}

	return superclasses;
}

/**
 * Lists the members of a class whose JSDoc comment contains a text.
 *
 * @param source The class, and the file that declares it
 * @param mark The text to look for
 * @returns The names of the members
 */
export function listMarkedMembers(
	{ node, owner }: ClassSource,
	mark: string,
): Array<string> {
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
