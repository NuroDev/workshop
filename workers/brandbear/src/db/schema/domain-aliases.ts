import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { brands } from './brands';

export const domainAliases = sqliteTable('domain_aliases', {
	aliasDomain: text('alias_domain').primaryKey(),
	canonicalDomain: text('canonical_domain')
		.notNull()
		.references(() => brands.domain, {
			onDelete: 'cascade',
		}),
});
