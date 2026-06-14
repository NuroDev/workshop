import type { JSX } from 'react';
import { Button, Heading, Link, Text } from 'react-email';

import { EmailLayout } from './layout';

export interface VerifyEmailProps {
	name: string;
	url: string;
}

/**
 * Email prompting a newly signed-up user to verify their email address
 */
export function VerifyEmail({ name, url }: VerifyEmailProps): JSX.Element {
	return (
		<EmailLayout
			preview='Confirm your email address'
			title='Verify your email'>
			<Heading className='mt-0 mb-4 text-xl font-semibold text-gray-900'>
				Welcome, {name}
			</Heading>
			<Text className='mt-0 mb-4 text-sm leading-5.5 text-gray-700'>
				Thanks for signing up! Confirm your email address to finish setting up
				your account.
			</Text>
			<Button
				className='inline-block rounded-md bg-gray-900 px-5 py-2.5 text-sm font-medium text-white no-underline'
				href={url}>
				Verify email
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
