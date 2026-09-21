import { TaggedError } from 'better-result';

/** HTTP status is safe to report; upstream bodies may contain private details. */
export class GitHubError extends TaggedError('GitHubError')<{
	message: string;
	status: number;
}> {
	constructor(status: number) {
		super({ message: `GitHub request failed (HTTP ${status}).`, status });
	}
}

/** Keep the underlying failure for diagnostics without exposing it in issue comments. */
export class ReproductionUploadError extends TaggedError('ReproductionUploadError')<{
	cause: unknown;
	message: string;
}> {
	constructor(cause: unknown) {
		super({
			cause,
			message:
				'Reproduction archive could not be uploaded. Check Worker logs and R2 configuration.',
		});
	}
}

/** Invalid or stale job state prevents an operation from proceeding. */
export class JobError extends TaggedError('JobError')<{ message: string }> {}

/** Repository checkout or sandbox setup failed. */
export class SandboxError extends TaggedError('SandboxError')<{ message: string }> {}

/** The reproduction archive violates its format or size contract. */
export class InvalidArchiveError extends TaggedError('InvalidArchiveError')<{
	message: string;
}> {}

/** Candidate changes violate the supported fix contract. */
export class InvalidFixError extends TaggedError('InvalidFixError')<{
	message: string;
}> {}
