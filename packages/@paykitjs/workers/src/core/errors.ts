import type { PayKitErrorCode } from './error-codes';
import { PAYKIT_ERROR_CODES } from './error-codes';

export class PayKitError extends Error {
	public readonly code: PayKitErrorCode;
	public readonly status: number;

	constructor(
		code: PayKitErrorCode,
		message?: string,
		public readonly cause?: unknown,
	) {
		const errorDef = PAYKIT_ERROR_CODES[code];
		super(message ?? errorDef.message);
		this.code = code;
		this.name = 'PayKitError';
		this.status = errorDef.status;
	}

	toJSON() {
		return {
			code: this.code,
			message: this.message,
			status: this.status,
		};
	}
}

export function isPayKitError(error: unknown): error is PayKitError {
	return error instanceof PayKitError;
}
