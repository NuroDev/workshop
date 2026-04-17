import { createInsertSchema, createSelectSchema, createUpdateSchema } from 'drizzle-zod';
import { z } from 'zod';
import { attempts, checkoutProfiles, products } from '~/db/schema';

export const ProductSelectSchema = createSelectSchema(products);
export const ProductInsertSchema = createInsertSchema(products);
export const ProductUpdateSchema = createUpdateSchema(products);

export const CheckoutProfileSelectSchema = createSelectSchema(checkoutProfiles);
export const CheckoutProfileInsertSchema = createInsertSchema(checkoutProfiles);
export const CheckoutProfileUpdateSchema = createUpdateSchema(checkoutProfiles);

export const AttemptSelectSchema = createSelectSchema(attempts);
export const AttemptInsertSchema = createInsertSchema(attempts);

/**
 * Public-facing profile shape — strips every ciphertext/IV column so raw
 * credentials never leave the server, but keeps the `card_last4` + `card_brand`
 * display fields.
 */
export const ProfilePublicSchema = CheckoutProfileSelectSchema.omit({
	cardCiphertext: true,
	cardIv: true,
	shippingAddressCiphertext: true,
	shippingAddressIv: true,
	siteCredentialsCiphertext: true,
	siteCredentialsIv: true,
}).extend({
	hasCard: z.boolean(),
	hasShippingAddress: z.boolean(),
	hasSiteCredentials: z.boolean(),
});

export type ProfilePublic = z.infer<typeof ProfilePublicSchema>;
