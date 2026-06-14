import type { JSX } from 'react';
import { Button, Heading, Link, Text } from 'react-email';

import { EmailLayout } from './layout';

export interface PasswordResetEmailProps {
	email: string;
	url: string;
}

/**
 * Email containing a link for the user to reset their account password
 */
export function PasswordResetEmail({ email, url }: PasswordResetEmailProps): JSX.Element {
	return (
		<EmailLayout
			preview='Reset your password'
			title='Reset your password'>
			<Heading className='mt-0 mb-4 text-xl font-semibold text-gray-900'>
				Reset your password
			</Heading>
			<Text className='mt-0 mb-4 text-sm leading-5.5 text-gray-700'>
				We received a request to reset the password for the account associated
				with <strong>{email}</strong>. Click the button below to choose a new one.
			</Text>
			<Button
				className='inline-block rounded-md bg-gray-900 px-5 py-2.5 text-sm font-medium text-white no-underline'
				href={url}>
				Reset password
			</Button>
			<Text className='mt-4 mb-4 text-sm leading-5.5 text-gray-700'>
				This link will expire in 1 hour. If the button doesn&apos;t work, copy and
				paste this URL into your browser:
			</Text>
			<Link
				className='text-[13px] break-all text-blue-600'
				href={url}>
				{url}
			</Link>
		</EmailLayout>
	);
}
