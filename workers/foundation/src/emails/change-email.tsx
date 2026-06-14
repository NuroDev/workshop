import type { JSX } from 'react';
import { Button, Heading, Link, Text } from 'react-email';

import { EmailLayout } from './layout';

export interface ChangeEmailProps {
	newEmail: string;
	oldEmail: string;
	url: string;
}

/**
 * Email asking the user to confirm a change to their account email address
 */
export function ChangeEmail({ newEmail, oldEmail, url }: ChangeEmailProps): JSX.Element {
	return (
		<EmailLayout
			preview='Confirm your new email address'
			title='Confirm your new email'>
			<Heading className='mt-0 mb-4 text-xl font-semibold text-gray-900'>
				Confirm your new email
			</Heading>
			<Text className='mt-0 mb-4 text-sm leading-5.5 text-gray-700'>
				We received a request to change the email on your account from{' '}
				<strong>{oldEmail}</strong> to <strong>{newEmail}</strong>. Confirm the
				change by clicking below.
			</Text>
			<Button
				className='inline-block rounded-md bg-gray-900 px-5 py-2.5 text-sm font-medium text-white no-underline'
				href={url}>
				Confirm new email
			</Button>
			<Text className='mt-4 mb-4 text-sm leading-5.5 text-gray-700'>
				If the button doesn&apos;t work, paste this URL into your browser:
			</Text>
			<Link
				className='text-[13px] break-all text-blue-600'
				href={url}>
				{url}
			</Link>
		</EmailLayout>
	);
}
