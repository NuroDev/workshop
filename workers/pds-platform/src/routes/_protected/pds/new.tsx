import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { getUserPds } from '~/actions/pds.action';
import { ProvisioningWizard } from '~/components/pds/provisioning-wizard';

export const Route = createFileRoute('/_protected/pds/new')({
	beforeLoad: async () => {
		// Redirect to dashboard if user already has a PDS
		const pds = await getUserPds();
		if (pds) throw redirect({ to: '/dashboard' });
	},
	component: NewPdsPage,
});

function NewPdsPage(): JSX.Element {
	return (
		<div className='py-8'>
			<div className='mb-8 text-center'>
				<h1 className='text-text-primary text-2xl font-bold'>
					Create Your PDS
				</h1>
				<p className='text-text-secondary mt-2 text-sm'>
					Set up your personal data server in a few steps.
				</p>
			</div>

			<ProvisioningWizard />
		</div>
	);
}
