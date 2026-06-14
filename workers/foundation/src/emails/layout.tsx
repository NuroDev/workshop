import type { JSX, ReactNode } from 'react';
import {
	Body,
	Container,
	Head,
	Hr,
	Html,
	Preview,
	Section,
	Tailwind,
	Text,
} from 'react-email';

interface EmailLayoutProps {
	children: ReactNode;
	preview: string;
	title: string;
}

/**
 * Shared branded shell wrapping the body of every transactional email
 */
export function EmailLayout({ children, preview, title }: EmailLayoutProps): JSX.Element {
	return (
		<Html lang='en'>
			<Head>
				<title>{title}</title>
			</Head>
			<Preview>{preview}</Preview>
			<Tailwind>
				<Body className='bg-[#f6f6f6] py-6 font-sans'>
					<Container className='mx-auto max-w-140 rounded-lg bg-white p-8'>
						<Section>
							<Text className='m-0 text-lg font-semibold text-gray-900'>
								Foundation
							</Text>
						</Section>
						<Hr className='my-6 border-gray-200' />
						<Section>{children}</Section>
						<Hr className='my-6 border-gray-200' />
						<Section>
							<Text className='m-0 text-xs leading-4.5 text-gray-400'>
								If you didn&apos;t request this, you can safely ignore
								this email.
							</Text>
						</Section>
					</Container>
				</Body>
			</Tailwind>
		</Html>
	);
}
