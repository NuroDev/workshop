import { defineRule } from 'vite-plus/lint/plugins';

const DATABASE_URL = /^(?:postgres|postgresql|mysql):\/\//iu;

export const noDirectDatabaseUrl = defineRule({
	create: (context) => ({
		Literal: (node): void => {
			if (typeof node.value !== 'string' || !DATABASE_URL.test(node.value)) return;

			context.report({
				messageId: 'noDirectDatabaseUrl',
				node,
			});
		},
		TemplateLiteral: (node): void => {
			const [head] = node.quasis;
			if (head === undefined || !DATABASE_URL.test(head.value.raw)) return;

			context.report({
				messageId: 'noDirectDatabaseUrl',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow a PostgreSQL or MySQL connection string in source, so a Worker connects through Hyperdrive and no password is committed.`,
		},
		messages: {
			noDirectDatabaseUrl: `Connect through a Hyperdrive binding, such as \`env.HYPERDRIVE.connectionString\`. A direct connection pays for a new TCP and TLS handshake on each request, and this string usually holds a password.`,
		},
		type: 'problem',
	},
});
