import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const tenantSettings = sqliteTable('tenant_settings', {
	brandName: text('brand_name'),
	cancellationPolicy: text('cancellation_policy'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	currency: text('currency').notNull().default('gbp'),
	googleCalendarId: text('google_calendar_id'),
	googleCalendarRefreshToken: text('google_calendar_refresh_token'),
	id: text('id').primaryKey(),
	logoUrl: text('logo_url'),
	primaryColor: text('primary_color'),
	secondaryColor: text('secondary_color'),
	sessionDuration: integer('session_duration').notNull().default(60),
	stripeAccountId: text('stripe_account_id'),
	timezone: text('timezone').notNull().default('Europe/London'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});
