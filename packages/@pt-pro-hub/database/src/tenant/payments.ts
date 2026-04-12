import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { INVOICE_STATUSES, PAYMENT_PLAN_STATUSES, PAYMENT_PLAN_TYPES } from '../enums';
import { clients } from './clients';

export const paymentPlans = sqliteTable('payment_plans', {
	amount: integer('amount').notNull(),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	currency: text('currency').notNull().default('gbp'),
	endsAt: integer('ends_at', { mode: 'timestamp' }),
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	sessionsIncluded: integer('sessions_included'),
	sessionsRemaining: integer('sessions_remaining'),
	startsAt: integer('starts_at', { mode: 'timestamp' }),
	status: text('status', { enum: PAYMENT_PLAN_STATUSES }).notNull().default('active'),
	stripePaymentIntentId: text('stripe_payment_intent_id'),
	stripeSubscriptionId: text('stripe_subscription_id'),
	type: text('type', { enum: PAYMENT_PLAN_TYPES }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const invoices = sqliteTable('invoices', {
	amount: integer('amount').notNull(),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	currency: text('currency').notNull().default('gbp'),
	dueAt: integer('due_at', { mode: 'timestamp' }),
	id: text('id').primaryKey(),
	paidAt: integer('paid_at', { mode: 'timestamp' }),
	paymentPlanId: text('payment_plan_id').references(() => paymentPlans.id),
	status: text('status', { enum: INVOICE_STATUSES }).notNull().default('draft'),
	stripeInvoiceId: text('stripe_invoice_id'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const paymentPlansRelations = relations(paymentPlans, ({ many, one }) => ({
	client: one(clients, {
		fields: [paymentPlans.clientId],
		references: [clients.id],
	}),
	invoices: many(invoices),
}));

export const invoicesRelations = relations(invoices, ({ one }) => ({
	client: one(clients, {
		fields: [invoices.clientId],
		references: [clients.id],
	}),
	paymentPlan: one(paymentPlans, {
		fields: [invoices.paymentPlanId],
		references: [paymentPlans.id],
	}),
}));
