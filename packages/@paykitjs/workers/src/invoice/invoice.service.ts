import { and, eq, sql } from 'drizzle-orm';
import type { PayKitContext } from '~/core/context';
import { generateId } from '~/core/utils';
import { findCustomerByProviderCustomerId } from '~/customer/customer.service';
import type { PayKitDatabase } from '~/database/index';
import { invoice, subscription } from '~/database/schema';
import type { ProviderInvoice } from '~/providers/provider';
import type { Invoice } from '~/types/models';

export async function upsertInvoiceRecord(
	database: PayKitDatabase,
	input: {
		customerId: string;
		invoice: ProviderInvoice;
		providerId: string;
		subscriptionId?: string | null;
	},
): Promise<Invoice> {
	const now = new Date();

	const existing = await database.query.invoice.findFirst({
		where: and(
			eq(invoice.providerId, input.providerId),
			sql`json_extract(${invoice.providerData}, '$.invoiceId') = ${input.invoice.providerInvoiceId}`,
		),
	});

	const values = {
		amount: input.invoice.totalAmount,
		currency: input.invoice.currency,
		customerId: input.customerId,
		description: null,
		hostedUrl: input.invoice.hostedUrl ?? null,
		periodEndAt: input.invoice.periodEndAt ?? null,
		periodStartAt: input.invoice.periodStartAt ?? null,
		providerData: { invoiceId: input.invoice.providerInvoiceId },
		providerId: input.providerId,
		status: input.invoice.status ?? 'unknown',
		subscriptionId: input.subscriptionId ?? null,
		type: input.subscriptionId ? 'subscription' : 'one_off',
		updatedAt: now,
	};

	if (existing) {
		await database.update(invoice).set(values).where(eq(invoice.id, existing.id));

		return { ...existing, ...values };
	}

	const id = generateId();
	const newInvoice = { ...values, createdAt: now, id };
	await database.insert(invoice).values(newInvoice);
	return newInvoice as Invoice;
}

export async function applyInvoiceWebhookAction(
	ctx: PayKitContext,
	action: {
		data: {
			invoice: ProviderInvoice;
			providerCustomerId: string;
			providerSubscriptionId?: string;
		};
		type: string;
	},
): Promise<string | null> {
	const customerRow = await findCustomerByProviderCustomerId(ctx.database, {
		providerCustomerId: action.data.providerCustomerId,
		providerId: ctx.provider.id,
	});
	if (!customerRow) return null;

	let subscriptionId: string | null = null;
	if (action.data.providerSubscriptionId) {
		const sub = await ctx.database.query.subscription.findFirst({
			where: eq(subscription.providerId, action.data.providerSubscriptionId),
		});
		subscriptionId = sub?.id ?? null;
	}

	await upsertInvoiceRecord(ctx.database, {
		customerId: customerRow.id,
		invoice: action.data.invoice,
		providerId: ctx.provider.id,
		subscriptionId,
	});

	return customerRow.id;
}
