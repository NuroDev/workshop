import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findManifest } from '#/oxlint/utils/manifest.ts';

const BINDING = /\b(?<name>\w+)['"]?:\s*bindings\.(?<helper>\w+)\(/gu;
const CLOUDFLARE_CONFIG = 'cloudflare.config.ts';

/**
 * The `bindings` helper that connects to another Worker. The other ones that have a
 * `fetch()`, such as `mtlsCertificate`, only speak HTTP.
 */
const SERVICE_HELPER = 'worker';

/**
 * Reads which `bindings` helper creates each binding of the Worker that a file belongs
 * to.
 *
 * @param filename Absolute path of the linted file
 * @returns The name of the helper by the name of the binding, empty without a config
 */
function readBindingHelpers(filename: string): Map<string, string> {
	const manifest = findManifest(new URL('.', pathToFileURL(filename)));
	const config = manifest && new URL(CLOUDFLARE_CONFIG, manifest);
	if (config === undefined || !existsSync(config)) {
		return new Map();
	}

	return new Map(
		Array.from(readFileSync(config, 'utf8').matchAll(BINDING), ({ groups }) => [
			groups?.['name'] ?? '',
			groups?.['helper'] ?? '',
		]),
	);
}

/**
 * Tells whether an expression reads the bindings of a Worker, as `env`, `this.env` or
 * `c.env` does.
 */
function isEnv(expression: ESTree.Node): boolean {
	const name =
		expression.type === 'MemberExpression' ? expression.property : expression;
	return name.type === 'Identifier' && name.name === 'env';
}

export const preferServiceRpc = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.property.type !== 'Identifier' ||
				callee.property.name !== 'fetch'
			) {
				return;
			}

			const binding = callee.object;
			if (
				binding.type !== 'MemberExpression' ||
				binding.property.type !== 'Identifier' ||
				!isEnv(binding.object)
			) {
				return;
			}

			const { name } = binding.property;
			// Without a config, only the usual name of static assets tells them apart.
			const helper =
				readBindingHelpers(context.filename).get(name) ??
				(name === 'ASSETS' ? 'assets' : SERVICE_HELPER);
			if (helper !== SERVICE_HELPER) {
				return;
			}

			context.report({
				data: { binding: name },
				messageId: 'preferServiceRpc',
				node: callee.property,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer an RPC method of a service binding over \`fetch()\`, so two Workers share types instead of an HTTP contract. A binding that \`${CLOUDFLARE_CONFIG}\` does not bind to a Worker, such as a certificate, is exempt.`,
		},
		messages: {
			preferServiceRpc: `Call an RPC method of \`{{binding}}\` instead of \`fetch()\`. Export a \`WorkerEntrypoint\` from the service, and the caller gets its method types.`,
		},
		type: 'suggestion',
	},
});
