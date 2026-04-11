import type { PayKitContext } from '~/core/context';
import { getProviderCustomerId } from '~/customer/customer.service';

export async function attachPaymentMethod(
	ctx: PayKitContext,
	input: {
		customerId: string;
		returnURL: string;
	},
): Promise<{ url: string }> {
	const customerRow = await ctx.database.query.customer.findFirst({
		where: (c, { eq }) => eq(c.id, input.customerId),
	});
	if (!customerRow) {
		throw new Error('Customer not found');
	}

	const providerCustomerId = getProviderCustomerId(customerRow, ctx.provider.id);
	if (!providerCustomerId) {
		throw new Error('Customer has no provider mapping');
	}

	return ctx.stripe.attachPaymentMethod({
		providerCustomerId,
		returnURL: input.returnURL,
	});
}

export async function detachPaymentMethod(
	ctx: PayKitContext,
	input: { providerMethodId: string },
): Promise<void> {
	await ctx.stripe.detachPaymentMethod({
		providerMethodId: input.providerMethodId,
	});
}
