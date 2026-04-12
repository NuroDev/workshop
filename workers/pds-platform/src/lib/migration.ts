import { getPdsEndpoint } from '@atcute/identity';
import {
	CompositeDidDocumentResolver,
	DohJsonHandleResolver,
	PlcDidDocumentResolver,
	WebDidDocumentResolver,
} from '@atcute/identity-resolver';
import { Result } from 'better-result';

// ──────────────────────────────────────────
// Types
// ──────────────────────────────────────────

export interface ResolvedIdentity {
	did: string;
	handle: string;
	pdsEndpoint: string;
}

export interface SourceSession {
	accessJwt: string;
	did: string;
	handle: string;
}

export interface MigrationStatus {
	activated: boolean;
	active: boolean;
	expectedBlobs: number;
	importedBlobs: number;
	indexedRecords: number;
	repoBlocks: number;
	repoCommit: string | null;
	repoRev: string | null;
	validDid: boolean;
}

export interface MigrationProgress {
	blobsFailed: number;
	blobsTotal: number;
	blobsTransferred: number;
	phase: 'authenticating' | 'blobs' | 'complete' | 'identity' | 'preferences' | 'repo';
}

// ──────────────────────────────────────────
// Identity Resolution
// ──────────────────────────────────────────

const didResolver = new CompositeDidDocumentResolver({
	methods: {
		plc: new PlcDidDocumentResolver(),
		web: new WebDidDocumentResolver(),
	},
});

const handleResolver = new DohJsonHandleResolver({
	dohUrl: 'https://cloudflare-dns.com/dns-query',
});

/**
 * Resolve a Bluesky handle to a DID + PDS endpoint.
 */
export async function resolveIdentity(
	handle: string,
): Promise<Result<ResolvedIdentity, Error>> {
	return Result.tryPromise(async () => {
		const did = await handleResolver.resolve(handle as `${string}.${string}`);
		if (!did) throw new Error(`Could not resolve handle "${handle}"`);

		const didDoc = await didResolver.resolve(did as `did:${'plc' | 'web'}:${string}`);
		const pdsEndpoint = getPdsEndpoint(didDoc);
		if (!pdsEndpoint) {
			throw new Error(`No PDS endpoint found in DID document for "${did}"`);
		}

		return { did, handle, pdsEndpoint };
	});
}

// ──────────────────────────────────────────
// Source PDS Client
// ──────────────────────────────────────────

/**
 * Authenticate to the source PDS with identifier + password.
 */
export async function authenticateToSource(
	pdsEndpoint: string,
	identifier: string,
	password: string,
): Promise<Result<SourceSession, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${pdsEndpoint}/xrpc/com.atproto.server.createSession`,
			{
				body: JSON.stringify({ identifier, password }),
				headers: { 'Content-Type': 'application/json' },
				method: 'POST',
			},
		);

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`Authentication failed: ${body}`);
		}

		const data = (await response.json()) as {
			accessJwt: string;
			did: string;
			handle: string;
		};

		return {
			accessJwt: data.accessJwt,
			did: data.did,
			handle: data.handle,
		};
	});
}

// ──────────────────────────────────────────
// Repository Export / Import
// ──────────────────────────────────────────

/**
 * Export the full repository from the source PDS as a CAR file.
 */
export async function exportRepo(
	pdsEndpoint: string,
	accessJwt: string,
	did: string,
): Promise<Result<ArrayBuffer, Error>> {
	return Result.tryPromise(async () => {
		const url = `${pdsEndpoint}/xrpc/com.atproto.sync.getRepo?did=${encodeURIComponent(did)}`;
		const response = await fetch(url, {
			headers: { Authorization: `Bearer ${accessJwt}` },
		});

		if (!response.ok) {
			throw new Error(
				`Failed to export repo: ${response.status} ${response.statusText}`,
			);
		}

		return response.arrayBuffer();
	});
}

/**
 * Import a CAR file into the target PDS.
 */
export async function importRepo(
	targetPdsEndpoint: string,
	authToken: string,
	carBytes: ArrayBuffer,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${targetPdsEndpoint}/xrpc/com.atproto.repo.importRepo`,
			{
				body: carBytes,
				headers: {
					Authorization: `Bearer ${authToken}`,
					'Content-Type': 'application/vnd.ipld.car',
				},
				method: 'POST',
			},
		);

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`Failed to import repo: ${body}`);
		}
	});
}

// ──────────────────────────────────────────
// Blob Transfer
// ──────────────────────────────────────────

/**
 * List blobs that the target PDS is missing (after repo import).
 */
export async function listMissingBlobs(
	targetPdsEndpoint: string,
	authToken: string,
): Promise<Result<Array<string>, Error>> {
	return Result.tryPromise(async () => {
		const blobs: Array<string> = [];
		let cursor: string | undefined;

		do {
			const params = new URLSearchParams();
			if (cursor) params.set('cursor', cursor);
			params.set('limit', '500');

			const response = await fetch(
				`${targetPdsEndpoint}/xrpc/com.atproto.repo.listMissingBlobs?${params}`,
				{
					headers: { Authorization: `Bearer ${authToken}` },
				},
			);

			if (!response.ok) {
				throw new Error(`Failed to list missing blobs: ${response.status}`);
			}

			const data = (await response.json()) as {
				blobs: Array<{ cid: string }>;
				cursor?: string;
			};

			for (const blob of data.blobs) {
				blobs.push(blob.cid);
			}

			cursor = data.cursor;
		} while (cursor);

		return blobs;
	});
}

/**
 * Transfer a single blob from the source PDS to the target PDS.
 */
export async function transferBlob(
	sourcePdsEndpoint: string,
	sourceAccessJwt: string,
	targetPdsEndpoint: string,
	targetAuthToken: string,
	did: string,
	cid: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		// Fetch blob from source
		const sourceUrl = `${sourcePdsEndpoint}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;
		const sourceResponse = await fetch(sourceUrl, {
			headers: { Authorization: `Bearer ${sourceAccessJwt}` },
		});

		if (!sourceResponse.ok) {
			throw new Error(`Failed to fetch blob ${cid}: ${sourceResponse.status}`);
		}

		const contentType =
			sourceResponse.headers.get('Content-Type') ?? 'application/octet-stream';
		const blobBytes = await sourceResponse.arrayBuffer();

		// Upload to target
		const targetResponse = await fetch(
			`${targetPdsEndpoint}/xrpc/com.atproto.repo.uploadBlob`,
			{
				body: blobBytes,
				headers: {
					Authorization: `Bearer ${targetAuthToken}`,
					'Content-Type': contentType,
				},
				method: 'POST',
			},
		);

		if (!targetResponse.ok) {
			throw new Error(`Failed to upload blob ${cid}: ${targetResponse.status}`);
		}
	});
}

// ──────────────────────────────────────────
// Preferences
// ──────────────────────────────────────────

/**
 * Transfer user preferences from source to target PDS.
 */
export async function transferPreferences(
	sourcePdsEndpoint: string,
	sourceAccessJwt: string,
	targetPdsEndpoint: string,
	targetAuthToken: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		// Get preferences from source
		const getResponse = await fetch(
			`${sourcePdsEndpoint}/xrpc/app.bsky.actor.getPreferences`,
			{
				headers: { Authorization: `Bearer ${sourceAccessJwt}` },
			},
		);

		if (!getResponse.ok) return; // Non-fatal

		const prefs = (await getResponse.json()) as { preferences: Array<unknown> };

		// Set preferences on target
		const putResponse = await fetch(
			`${targetPdsEndpoint}/xrpc/app.bsky.actor.putPreferences`,
			{
				body: JSON.stringify(prefs),
				headers: {
					Authorization: `Bearer ${targetAuthToken}`,
					'Content-Type': 'application/json',
				},
				method: 'POST',
			},
		);

		if (!putResponse.ok) return; // Non-fatal
	});
}

// ──────────────────────────────────────────
// Identity Update (PLC Operation)
// ──────────────────────────────────────────

/**
 * Request a PLC operation signature token from the source PDS.
 * This triggers an email to the account holder.
 */
export async function requestPlcSignature(
	sourcePdsEndpoint: string,
	sourceAccessJwt: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${sourcePdsEndpoint}/xrpc/com.atproto.identity.requestPlcOperationSignature`,
			{
				headers: { Authorization: `Bearer ${sourceAccessJwt}` },
				method: 'POST',
			},
		);

		if (!response.ok) {
			throw new Error(`Failed to request PLC signature: ${response.status}`);
		}
	});
}

/**
 * Sign a PLC operation on the source PDS to update the DID document.
 * The token comes from an email sent by requestPlcSignature.
 */
export async function signPlcOperation(
	sourcePdsEndpoint: string,
	sourceAccessJwt: string,
	token: string,
	newPdsEndpoint: string,
	newSigningKeyDid: string,
): Promise<Result<{ operation: unknown }, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${sourcePdsEndpoint}/xrpc/com.atproto.identity.signPlcOperation`,
			{
				body: JSON.stringify({
					alsoKnownAs: undefined, // Keep existing
					rotationKeys: undefined, // Keep existing
					services: {
						atproto_pds: {
							endpoint: newPdsEndpoint,
							type: 'AtprotoPersonalDataServer',
						},
					},
					token,
					verificationMethods: {
						atproto: newSigningKeyDid,
					},
				}),
				headers: {
					Authorization: `Bearer ${sourceAccessJwt}`,
					'Content-Type': 'application/json',
				},
				method: 'POST',
			},
		);

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`Failed to sign PLC operation: ${body}`);
		}

		const data = (await response.json()) as { operation: unknown };
		return data;
	});
}

/**
 * Submit a signed PLC operation to the PLC directory.
 */
export async function submitPlcOperation(
	did: string,
	operation: unknown,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(`https://plc.directory/${did}`, {
			body: JSON.stringify(operation),
			headers: { 'Content-Type': 'application/json' },
			method: 'POST',
		});

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`Failed to submit PLC operation: ${body}`);
		}
	});
}

/**
 * Activate an account on the target PDS.
 */
export async function activateAccount(
	targetPdsEndpoint: string,
	authToken: string,
): Promise<Result<void, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${targetPdsEndpoint}/xrpc/com.atproto.server.activateAccount`,
			{
				headers: { Authorization: `Bearer ${authToken}` },
				method: 'POST',
			},
		);

		if (!response.ok) {
			throw new Error(`Failed to activate account: ${response.status}`);
		}
	});
}

/**
 * Check the migration status of an account on the target PDS.
 */
export async function checkAccountStatus(
	targetPdsEndpoint: string,
	authToken: string,
): Promise<Result<MigrationStatus, Error>> {
	return Result.tryPromise(async () => {
		const response = await fetch(
			`${targetPdsEndpoint}/xrpc/com.atproto.server.checkAccountStatus`,
			{
				headers: { Authorization: `Bearer ${authToken}` },
			},
		);

		if (!response.ok) {
			throw new Error(`Failed to check account status: ${response.status}`);
		}

		return (await response.json()) as MigrationStatus;
	});
}
