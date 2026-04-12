import { and, eq } from 'drizzle-orm';
import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';

/**
 * Check pending custom domains for DNS verification.
 * Looks for a TXT record at `_atproto.<domain>` containing `did=<did>`.
 */
export async function verifyPendingDomains(): Promise<void> {
	const pending = await db.client
		.select({
			did: pdsInstance.did,
			domain: pdsDomain.domain,
			id: pdsDomain.id,
			verificationToken: pdsDomain.verificationToken,
		})
		.from(pdsDomain)
		.innerJoin(pdsInstance, eq(pdsDomain.pdsInstanceId, pdsInstance.id))
		.where(
			and(
				eq(pdsDomain.type, 'custom'),
				eq(pdsDomain.verificationStatus, 'pending'),
			),
		);

	for (const domain of pending) {
		try {
			const verified = await checkDnsTxtRecord(domain.domain, domain.did);

			await db.client
				.update(pdsDomain)
				.set({
					updatedAt: new Date(),
					verificationStatus: verified ? 'verified' : 'pending',
					verifiedAt: verified ? new Date() : null,
				})
				.where(eq(pdsDomain.id, domain.id));
		} catch (error) {
			console.error(`DNS verification failed for ${domain.domain}:`, error);
		}
	}
}

/**
 * Check if a domain has a valid `_atproto` TXT record.
 * Uses Cloudflare's DNS-over-HTTPS resolver.
 */
async function checkDnsTxtRecord(domain: string, expectedDid: string): Promise<boolean> {
	const name = `_atproto.${domain}`;
	const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`;

	const response = await fetch(url, {
		headers: { Accept: 'application/dns-json' },
	});

	if (!response.ok) return false;

	const data = (await response.json()) as {
		Answer?: Array<{ data: string; type: number }>;
	};

	if (!data.Answer) return false;

	const expectedValue = `did=${expectedDid}`;
	return data.Answer.some((record) => {
		// TXT records are wrapped in quotes
		const value = record.data.replace(/^"|"$/g, '');
		return value === expectedValue;
	});
}
