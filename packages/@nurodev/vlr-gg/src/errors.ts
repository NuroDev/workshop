import { TaggedError } from 'better-result';

/**
 * A page does not have the markup that its parser reads. The site changed, or it served
 * another page, such as an error or a bot check.
 */
export class MarkupError extends TaggedError('MarkupError')<{
	message: string;
	page: string;
	selector: string;
}> {
	constructor(args: { page: string; selector: string }) {
		super({
			message: `The ${args.page} page has no \`${args.selector}\``,
			page: args.page,
			selector: args.selector,
		});
	}
}
