import { TaggedError } from 'better-result';

/**
 * The response's `Content-Type` was rejected by the caller's expectation —
 * e.g. we asked for HTML but got `application/pdf`.
 *
 * Distinct from `@result/fetch`'s `HttpError` (which is about *status*) and
 * `ParseError` (which would only fire if we used `safeFetch`'s `as`
 * option — we read the body ourselves to enforce a byte cap).
 */
export class WrongTypeError extends TaggedError('WrongTypeError')<{
	contentType: string;
	expected: string;
	message: string;
	url: string;
}>() {
	/**
	 * @param args.contentType - The actual `Content-Type` returned.
	 * @param args.expected - Human-readable summary of what was wanted (e.g. `'html'`).
	 * @param args.url - The request URL.
	 */
	constructor(args: { contentType: string; expected: string; url: string }) {
		super({
			contentType: args.contentType,
			expected: args.expected,
			message: `Expected ${args.expected} from ${args.url}, got "${args.contentType}"`,
			url: args.url,
		});
	}
}

/**
 * The response body exceeded our hard byte cap. Surfaced before we materialise
 * the full payload so a hostile target can't blow the worker's memory budget.
 */
export class TooLargeError extends TaggedError('TooLargeError')<{
	capBytes: number;
	message: string;
	observedBytes: number | null;
	url: string;
}>() {
	/**
	 * @param args.capBytes - The configured byte cap.
	 * @param args.observedBytes - Bytes seen so far, or `null` if we only know from `Content-Length`.
	 * @param args.url - The request URL.
	 */
	constructor(args: { capBytes: number; observedBytes: number | null; url: string }) {
		const seen = args.observedBytes ?? '>=cap';
		super({
			capBytes: args.capBytes,
			message: `Response from ${args.url} exceeded ${args.capBytes} bytes (saw ${seen})`,
			observedBytes: args.observedBytes,
			url: args.url,
		});
	}
}
