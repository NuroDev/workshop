import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { getUserPds } from '~/actions/pds.action';

export const Route = createFileRoute('/_protected/pds/domains')({
	loader: async () => {
		const pds = await getUserPds();
		if (!pds) throw redirect({ to: '/pds/new' });
		return { pds };
	},
	component: PdsDomainsPage,
});

function PdsDomainsPage(): JSX.Element {
	const { pds } = Route.useLoaderData();

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Domains</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Manage custom domains for your PDS.
			</p>

			<div className='mt-8 space-y-6'>
				{/* Current subdomain */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Default Subdomain
					</h2>
					<p className='text-text-primary mt-2 font-mono text-sm'>
						{pds.pdsHostname}
					</p>
					<p className='text-text-muted mt-1 text-xs'>
						This is your primary PDS address and cannot be changed.
					</p>
				</div>

				{/* Custom domain (placeholder) */}
				<div className='border-border rounded-lg border p-5'>
					<h2 className='text-text-primary text-base font-semibold'>
						Custom Domain
					</h2>
					<p className='text-text-secondary mt-2 text-sm'>
						Custom domain support is coming soon. You'll be able to
						use your own domain as your PDS address and AT Protocol
						handle.
					</p>
				</div>
			</div>
		</div>
	);
}
