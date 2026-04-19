import { render } from '@react-email/render';
import { Result } from 'better-result';
import { env } from 'cloudflare:workers';
import type { ReactElement } from 'react';

const FROM_ADDRESS = 'App Worker <noreply@mail.nuro.dev>';

interface SendEmailOptions {
	/**
	 * Subject line shown in the recipient's inbox.
	 */
	subject: string;

	/**
	 * Rendered React Email element used for both HTML and plain-text bodies.
	 */
	template: ReactElement;

	/**
	 * Recipient address. Must be a fully-qualified mailbox (e.g. `user@example.com`).
	 */
	to: string;
}

/**
 * Sends a transactional email through the Cloudflare Email Service binding.
 *
 * Renders the provided React Email template to both HTML and plain text, then
 * dispatches the message via `env.EMAIL.send()`. Errors from rendering or
 * sending are captured in the returned `Result` rather than thrown.
 *
 * @param options - Subject, template, and recipient for the outgoing message; see {@link SendEmailOptions}.
 *
 * @returns A `Result` resolving to the email's `messageId` on success, or the underlying `Error` on failure.
 */
export async function sendEmail({
	subject,
	template,
	to,
}: SendEmailOptions): Promise<Result<{ messageId: string }, Error>> {
	return Result.tryPromise(async () => {
		const [html, text] = await Promise.all([
			render(template),
			render(template, { plainText: true }),
		]);

		const { messageId } = await env.EMAIL.send({
			from: FROM_ADDRESS,
			html,
			subject,
			text,
			to,
		});

		return {
			messageId,
		};
	});
}
