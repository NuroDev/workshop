import { relations, sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import {
	AttemptOutcome,
	ProductMode,
	ProductPriority,
	ProductState,
	SiteSlug,
} from '~/constants';

const asEnum = <T extends Record<string, string>>(obj: T) =>
	Object.values(obj) as [T[keyof T], ...Array<T[keyof T]>];

export const checkoutProfiles = sqliteTable('checkout_profiles', {
	cardBrand: text('card_brand'),
	cardCiphertext: text('card_ciphertext'),
	cardIv: text('card_iv'),
	cardLast4: text('card_last4'),
	createdAt: integer('created_at')
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
	id: text('id').primaryKey(),
	label: text('label').notNull(),
	shippingAddressCiphertext: text('shipping_address_ciphertext'),
	shippingAddressIv: text('shipping_address_iv'),
	shippingName: text('shipping_name'),
	siteCredentialsCiphertext: text('site_credentials_ciphertext'),
	siteCredentialsIv: text('site_credentials_iv'),
	updatedAt: integer('updated_at')
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
});

export const products = sqliteTable('products', {
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: integer('created_at')
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
	id: text('id').primaryKey(),
	intervalSeconds: integer('interval_seconds').notNull().default(10),
	lastCheckedAt: integer('last_checked_at'),
	lastInStockAt: integer('last_in_stock_at'),
	lastState: text('last_state', { enum: asEnum(ProductState) })
		.notNull()
		.default(ProductState.UNKNOWN),
	mode: text('mode', { enum: asEnum(ProductMode) })
		.notNull()
		.default(ProductMode.NOTIFY),
	priority: text('priority', { enum: asEnum(ProductPriority) })
		.notNull()
		.default(ProductPriority.SLOW),
	profileId: text('profile_id').references(() => checkoutProfiles.id, {
		onDelete: 'set null',
	}),
	site: text('site', { enum: asEnum(SiteSlug) }).notNull(),
	targetPriceCents: integer('target_price_cents'),
	title: text('title'),
	updatedAt: integer('updated_at')
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
	url: text('url').notNull(),
});

export const attempts = sqliteTable('attempts', {
	durationMs: integer('duration_ms'),
	errorMessage: text('error_message'),
	id: text('id').primaryKey(),
	metaJson: text('meta_json'),
	orderRef: text('order_ref'),
	outcome: text('outcome', { enum: asEnum(AttemptOutcome) }).notNull(),
	priceCents: integer('price_cents'),
	productId: text('product_id')
		.notNull()
		.references(() => products.id, { onDelete: 'cascade' }),
	startedAt: integer('started_at')
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
});

export const productsRelations = relations(products, ({ many, one }) => ({
	attempts: many(attempts),
	profile: one(checkoutProfiles, {
		fields: [products.profileId],
		references: [checkoutProfiles.id],
	}),
}));

export const checkoutProfilesRelations = relations(checkoutProfiles, ({ many }) => ({
	products: many(products),
}));

export const attemptsRelations = relations(attempts, ({ one }) => ({
	product: one(products, {
		fields: [attempts.productId],
		references: [products.id],
	}),
}));

export type Product = typeof products.$inferSelect;
export type ProductInsert = typeof products.$inferInsert;
export type CheckoutProfile = typeof checkoutProfiles.$inferSelect;
export type CheckoutProfileInsert = typeof checkoutProfiles.$inferInsert;
export type Attempt = typeof attempts.$inferSelect;
export type AttemptInsert = typeof attempts.$inferInsert;
