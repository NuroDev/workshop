import type { JSX } from 'react';
import { Button, Heading, Link, Text } from 'react-email';

import { EmailLayout } from './layout';

export interface DataExportReadyEmailProps {
	expiresAt: Date;
	name: string;
	url: string;
}

/**
 * Email notifying a user that their requested data export is ready to download
 */
export function DataExportReadyEmail({
	expiresAt,
	name,
	url,
}: DataExportReadyEmailProps): JSX.Element {
	const expiresOn = expiresAt.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
	});

	return (
		<EmailLayout
			preview='Your data export is ready to download'
			title='Your data export is ready'>
			<Heading className='mt-0 mb-4 text-xl font-semibold text-gray-900'>
				Your data export is ready
			</Heading>
			<Text className='mt-0 mb-4 text-sm leading-5.5 text-gray-700'>
				Hi {name}, the data export you requested is ready. Click the button below
				to download a zip of everything we hold about your account.
			</Text>
			<Button
				className='inline-block rounded-md bg-gray-900 px-5 py-2.5 text-sm font-medium text-white no-underline'
				href={url}>
				Download export
			</Button>
			<Text className='mt-4 mb-4 text-sm leading-5.5 text-gray-700'>
				This link expires on <strong>{expiresOn}</strong>. After that date the
				file is permanently deleted and you&apos;ll need to request a new export.
				If the button doesn&apos;t work, copy and paste this URL into your
				browser:
			</Text>
			<Link
				className='text-[13px] break-all text-blue-600'
				href={url}>
				{url}
			</Link>
			<Text className='mt-6 mb-0 text-xs leading-4.5 text-gray-500'>
				If you didn&apos;t request this export, please change your password and
				revoke any sessions you don&apos;t recognise from the settings page.
			</Text>
		</EmailLayout>
	);
}
