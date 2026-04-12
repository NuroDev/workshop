import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import {
	addCustomDomain,
	getPdsWithDomains,
	removeCustomDomain,
} from '~/actions/domain.action';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import type { pdsDomain } from '~/db/schema';

type PdsDomainRecord = typeof pdsDomain.$inferSelect;

export const Route = createFileRoute('/_protected/pds/domains')({
	component: PdsDomainsPage,
	loader: async () => {
		const data = await getPdsWithDomains();
		if (!data) throw redirect({ to: '/pds/new' });
		return data;
	},
});

const VERIFICATION_BADGE: Record<string, { className: string; label: string }> = {
	failed: {
		className: 'bg-red-500/10 text-red-500',
		label: 'Failed',
	},
	pending: {
		className: 'bg-yellow-500/10 text-yellow-500',
		label: 'Pending',
	},
	verified: {
		className: 'bg-green-500/10 text-green-500',
		label: 'Verified',
	},
};

function PdsDomainsPage(): JSX.Element {
	const { domains } = Route.useLoaderData() as { domains: Array<PdsDomainRecord> };
	const router = useRouter();

	const [newDomain, setNewDomain] = useState('');
	const [isAdding, setIsAdding] = useState(false);
	const [addError, setAddError] = useState('');
	const [removingId, setRemovingId] = useState<string | null>(null);

	// Newly added domain info for showing DNS instructions
	const [dnsInstructions, setDnsInstructions] = useState<{
		did: string;
		domain: string;
		verificationToken: string;
	} | null>(null);

	const subdomain = domains.find((d) => d.type === 'subdomain');
	const customDomains = domains.filter((d) => d.type === 'custom');

	async function handleAddDomain() {
		if (!newDomain) return;
		setIsAdding(true);
		setAddError('');

		try {
			const result = await addCustomDomain({
				data: { domain: newDomain.toLowerCase().trim() },
			});
			setDnsInstructions(result);
			setNewDomain('');
			toast('Domain added. Configure DNS to verify it.', {
				type: 'success',
			});
			router.invalidate();
		} catch (error) {
			const message =
				error instanceof Error ? error.message : 'Failed to add domain';
			setAddError(message);
			toast(message, { type: 'error' });
		} finally {
			setIsAdding(false);
		}
	}

	async function handleRemove(domainId: string) {
		setRemovingId(domainId);
		try {
			await removeCustomDomain({ data: domainId });
			toast('Domain removed.', { type: 'success' });
			router.invalidate();
		} catch (error) {
			const message =
				error instanceof Error ? error.message : 'Failed to remove domain';
			toast(message, { type: 'error' });
		} finally {
			setRemovingId(null);
		}
	}

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Domains</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Manage custom domains for your PDS.
			</p>

			<div className='mt-8 space-y-6'>
				{/* Default subdomain */}
				{subdomain && (
					<div className='border-border rounded-lg border p-5'>
						<h2 className='text-text-primary text-base font-semibold'>
							Default Subdomain
						</h2>
						<p className='text-text-primary mt-2 font-mono text-sm'>
							{subdomain.domain}
						</p>
						<p className='text-text-muted mt-1 text-xs'>
							This is your primary PDS address and cannot be changed.
						</p>
					</div>
				)}

				{/* Custom domains list */}
				{customDomains.length > 0 && (
					<div className='border-border rounded-lg border p-5'>
						<h2 className='text-text-primary text-base font-semibold'>
							Custom Domains
						</h2>
						<ul className='divide-border mt-3 divide-y'>
							{customDomains.map((domain) => {
								const badge =
									VERIFICATION_BADGE[domain.verificationStatus] ??
									VERIFICATION_BADGE.pending;
								return (
									<li
										className='flex items-center justify-between py-3'
										key={domain.id}>
										<div>
											<p className='text-text-primary font-mono text-sm'>
												{domain.domain}
											</p>
											<span
												className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
												{badge.label}
											</span>
										</div>
										<Button
											disabled={removingId === domain.id}
											onClick={() => handleRemove(domain.id)}
											size='sm'
											variant='danger'>
											{removingId === domain.id
												? 'Removing...'
												: 'Remove'}
										</Button>
									</li>
								);
							})}
						</ul>
					</div>
				)}

				{/* Add custom domain */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Add Custom Domain
					</h2>
					<p className='text-text-secondary mt-2 text-sm'>
						Use your own domain as a PDS address or AT Protocol handle.
					</p>

					<div className='mt-4 flex gap-2'>
						<div className='flex-1'>
							<InputField
								label='Domain'
								onChange={(e) =>
									setNewDomain((e.target as HTMLInputElement).value)
								}
								placeholder='pds.yourdomain.com'
								value={newDomain}
							/>
						</div>
						<div className='flex items-end'>
							<Button
								disabled={!newDomain || isAdding}
								onClick={handleAddDomain}>
								{isAdding ? 'Adding...' : 'Add'}
							</Button>
						</div>
					</div>

					{addError && <p className='text-danger mt-2 text-sm'>{addError}</p>}
				</div>

				{/* DNS instructions */}
				{dnsInstructions && (
					<div className='border-accent/30 bg-accent/5 rounded-lg border p-5'>
						<h2 className='text-text-primary text-base font-semibold'>
							DNS Configuration Required
						</h2>
						<p className='text-text-secondary mt-2 text-sm'>
							Add the following TXT record to verify ownership of{' '}
							<span className='font-mono'>{dnsInstructions.domain}</span>:
						</p>

						<dl className='mt-4 space-y-3'>
							<div>
								<dt className='text-text-muted text-xs font-medium'>
									Record Type
								</dt>
								<dd className='text-text-primary mt-0.5 font-mono text-sm'>
									TXT
								</dd>
							</div>
							<div>
								<dt className='text-text-muted text-xs font-medium'>
									Name / Host
								</dt>
								<dd className='text-text-primary mt-0.5 font-mono text-sm'>
									_atproto.{dnsInstructions.domain}
								</dd>
							</div>
							<div>
								<dt className='text-text-muted text-xs font-medium'>
									Value
								</dt>
								<dd className='text-text-primary mt-0.5 font-mono text-sm break-all'>
									did={dnsInstructions.did}
								</dd>
							</div>
						</dl>

						<p className='text-text-muted mt-4 text-xs'>
							DNS changes can take up to an hour to propagate. We check
							verification automatically every hour.
						</p>

						<Button
							className='mt-3'
							onClick={() => setDnsInstructions(null)}
							size='sm'
							variant='secondary'>
							Dismiss
						</Button>
					</div>
				)}
			</div>
		</div>
	);
}
