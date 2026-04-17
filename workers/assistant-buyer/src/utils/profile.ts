import { eq } from 'drizzle-orm';
import type { DecryptedProfile } from '~/adapters/types';
import { db } from '~/db';
import { checkoutProfiles } from '~/db/schema';
import { decrypt } from '~/utils/crypto';

/**
 * Loads a checkout profile by id and decrypts its sensitive fields in-memory.
 * Returns `null` if the profile doesn't exist — caller decides how to handle
 * missing data per-step.
 */
export async function loadProfile(
	profileId: string | null,
	encryptionKey: string,
): Promise<DecryptedProfile | null> {
	if (!profileId) return null;

	const [row] = await db
		.select()
		.from(checkoutProfiles)
		.where(eq(checkoutProfiles.id, profileId))
		.limit(1);

	if (!row) return null;

	const card =
		row.cardCiphertext && row.cardIv
			? (JSON.parse(
					await decrypt(
						{ ciphertext: row.cardCiphertext, iv: row.cardIv },
						encryptionKey,
					),
				) as DecryptedProfile['card'])
			: null;

	const shipping =
		row.shippingAddressCiphertext && row.shippingAddressIv
			? (JSON.parse(
					await decrypt(
						{
							ciphertext: row.shippingAddressCiphertext,
							iv: row.shippingAddressIv,
						},
						encryptionKey,
					),
				) as DecryptedProfile['shippingAddress'])
			: null;

	const credentials =
		row.siteCredentialsCiphertext && row.siteCredentialsIv
			? (JSON.parse(
					await decrypt(
						{
							ciphertext: row.siteCredentialsCiphertext,
							iv: row.siteCredentialsIv,
						},
						encryptionKey,
					),
				) as DecryptedProfile['credentials'])
			: null;

	return {
		card,
		credentials,
		id: row.id,
		label: row.label,
		shippingAddress: shipping,
	};
}
