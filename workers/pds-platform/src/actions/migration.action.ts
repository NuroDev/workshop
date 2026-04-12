import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod/mini';
import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import { createR2Bucket, deployDispatchWorker } from '~/lib/cloudflare-api';
import {
	generateAuthToken,
	generateJwtSecret,
	generateSigningKeypair,
	hashPassword,
} from '~/lib/crypto';
import { isLocalDev } from '~/lib/dispatch';
import {
	activateAccount,
	authenticateToSource,
	exportRepo,
	importRepo,
	listMissingBlobs,
	requestPlcSignature,
	resolveIdentity,
	signPlcOperation,
	submitPlcOperation,
	transferBlob,
	transferPreferences,
} from '~/lib/migration';

// TODO(@nuro): Replace with actual platform hostname once decided
const PLATFORM_HOSTNAME = 'pds.example.com';

const ResolveInput = z.object({
	handle: z.string().check(z.minLength(1, 'Handle is required')),
});

const StartMigrationInput = z.object({
	dataLocation: z.union([
		z.literal('auto'),
		z.literal('eu'),
		z.literal('wnam'),
		z.literal('enam'),
		z.literal('sam'),
		z.literal('weur'),
		z.literal('eeur'),
		z.literal('apac'),
		z.literal('oc'),
		z.literal('afr'),
		z.literal('me'),
	]),
	handle: z.string(),
	hostname: z
		.string()
		.check(
			z.minLength(3, 'Hostname must be at least 3 characters'),
			z.maxLength(63, 'Hostname must be at most 63 characters'),
			z.regex(
				/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/,
				'Lowercase alphanumeric with optional hyphens',
			),
		),
	password: z.string().check(z.minLength(8, 'Password must be at least 8 characters')),
	sourcePassword: z.string().check(z.minLength(1, 'Source password is required')),
});

/**
 * Resolve a Bluesky handle to DID + PDS endpoint.
 */
export const resolveHandle = createServerFn({ method: 'POST' })
	.inputValidator(ResolveInput)
	.handler(async ({ data }) => {
		const result = await resolveIdentity(data.handle);
		if (result.isErr()) throw result.error;
		return result.value;
	});

/**
 * Start the migration process:
 * 1. Authenticate to source PDS
 * 2. Provision new PDS (deactivated, with did:plc)
 * 3. Export repo from source -> import to target
 * 4. Transfer preferences
 * 5. Transfer blobs
 */
export const startMigration = createServerFn({ method: 'POST' })
	.inputValidator(StartMigrationInput)
	.handler(async ({ data }) => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		// Check user doesn't already have a PDS
		const existing = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (existing) throw new Error('You already have a PDS instance.');

		// Resolve source identity
		const identityResult = await resolveIdentity(data.handle);
		if (identityResult.isErr()) throw identityResult.error;
		const { did, pdsEndpoint: sourcePdsEndpoint } = identityResult.value;

		// Authenticate to source PDS
		const authResult = await authenticateToSource(
			sourcePdsEndpoint,
			did,
			data.sourcePassword,
		);
		if (authResult.isErr()) throw authResult.error;
		const sourceSession = authResult.value;

		// Provision new PDS (deactivated) with the existing did:plc
		const pdsHostname = `${data.hostname}.${PLATFORM_HOSTNAME}`;
		const targetPdsEndpoint = `https://${pdsHostname}`;
		const scriptName = `pds-${data.hostname}`;
		const r2BucketName = `pds-blobs-${data.hostname}`;
		const pdsId = `pds_${nanoid()}`;
		const domainId = `dom_${nanoid()}`;
		const now = new Date();

		const keypair = await generateSigningKeypair();
		const authToken = generateAuthToken();
		const jwtSecret = generateJwtSecret();
		const passwordHash = await hashPassword(data.password);

		// Create D1 records with status 'provisioning'
		await db.client.batch([
			db.client.insert(pdsInstance).values({
				createdAt: now,
				dataLocation: data.dataLocation,
				did,
				dispatchScriptName: scriptName,
				handle: data.handle,
				id: pdsId,
				pdsHostname,
				r2BucketName,
				signingKeyPublic: keypair.publicKey,
				status: 'provisioning',
				updatedAt: now,
				userId: session.user.id,
			}),
			db.client.insert(pdsDomain).values({
				createdAt: now,
				domain: pdsHostname,
				id: domainId,
				isPrimary: true,
				pdsInstanceId: pdsId,
				type: 'subdomain',
				updatedAt: now,
				verificationStatus: 'verified',
				verifiedAt: now,
			}),
		]);

		try {
			const local = isLocalDev();

			if (!local) {
				// Deploy the worker (deactivated)
				const bucketResult = await createR2Bucket(
					r2BucketName,
					data.dataLocation,
				);
				if (bucketResult.isErr()) throw bucketResult.error;

				const scriptPath = path.resolve(
					path.dirname(new URL(import.meta.url).pathname),
					'../../pds-template/dist/pds-worker.js',
				);
				const script = await readFile(scriptPath, 'utf-8');

				const deployResult = await deployDispatchWorker({
					bindings: [
						{
							class_name: 'AccountDurableObject',
							name: 'ACCOUNT',
							type: 'durable_object_namespace',
						},
						{
							bucket_name: r2BucketName,
							name: 'BLOBS',
							type: 'r2_bucket',
						},
					],
					envVars: {
						DATA_LOCATION: data.dataLocation,
						DID: did,
						HANDLE: data.handle,
						INITIAL_ACTIVE: 'false',
						PDS_HOSTNAME: pdsHostname,
						SIGNING_KEY_PUBLIC: keypair.publicKey,
					},
					script,
					scriptName,
					secrets: {
						AUTH_TOKEN: authToken,
						JWT_SECRET: jwtSecret,
						PASSWORD_HASH: passwordHash,
						SIGNING_KEY: keypair.privateKey,
					},
				});

				if (deployResult.isErr()) throw deployResult.error;
			}

			// Export repo from source
			const repoResult = await exportRepo(
				sourcePdsEndpoint,
				sourceSession.accessJwt,
				did,
			);
			if (repoResult.isErr()) throw repoResult.error;

			// Import repo to target (skip in local dev — no real PDS worker)
			if (!local) {
				const importResult = await importRepo(
					targetPdsEndpoint,
					authToken,
					repoResult.value,
				);
				if (importResult.isErr()) throw importResult.error;
			}

			// Transfer preferences (non-fatal)
			if (!local) {
				await transferPreferences(
					sourcePdsEndpoint,
					sourceSession.accessJwt,
					targetPdsEndpoint,
					authToken,
				);
			}

			// Transfer blobs
			let blobsTransferred = 0;
			let blobsFailed = 0;

			if (!local) {
				const missingResult = await listMissingBlobs(
					targetPdsEndpoint,
					authToken,
				);
				if (missingResult.isOk()) {
					const missingBlobs = missingResult.value;

					for (const cid of missingBlobs) {
						const blobResult = await transferBlob(
							sourcePdsEndpoint,
							sourceSession.accessJwt,
							targetPdsEndpoint,
							authToken,
							did,
							cid,
						);

						if (blobResult.isOk()) {
							blobsTransferred++;
						} else {
							blobsFailed++;
							console.error(
								`Blob transfer failed for ${cid}:`,
								blobResult.error,
							);
						}
					}
				}
			}

			// Mark as active (identity update happens separately)
			await db.client
				.update(pdsInstance)
				.set({ status: 'active', updatedAt: new Date() })
				.where(eq(pdsInstance.id, pdsId));

			return {
				blobsFailed,
				blobsTransferred,
				did,
				pdsHostname,
				pdsId,
				sourceAccessJwt: sourceSession.accessJwt,
				sourcePdsEndpoint,
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Migration failed';
			await db.client
				.update(pdsInstance)
				.set({
					provisioningError: message,
					status: 'error',
					updatedAt: new Date(),
				})
				.where(eq(pdsInstance.id, pdsId));
			throw error;
		}
	});

/**
 * Request the PLC operation signature token (triggers email).
 */
export const requestIdentityToken = createServerFn({ method: 'POST' })
	.inputValidator(
		z.object({
			sourceAccessJwt: z.string(),
			sourcePdsEndpoint: z.string(),
		}),
	)
	.handler(async ({ data }) => {
		const result = await requestPlcSignature(
			data.sourcePdsEndpoint,
			data.sourceAccessJwt,
		);
		if (result.isErr()) throw result.error;
		return { success: true };
	});

/**
 * Complete the identity update: sign PLC operation and submit to directory.
 */
export const updateIdentity = createServerFn({ method: 'POST' })
	.inputValidator(
		z.object({
			plcToken: z.string().check(z.minLength(1)),
			sourceAccessJwt: z.string(),
			sourcePdsEndpoint: z.string(),
		}),
	)
	.handler(async ({ data }) => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (!instance) throw new Error('No PDS instance found.');

		const targetPdsEndpoint = `https://${instance.pdsHostname}`;

		// Sign the PLC operation via source PDS
		const signResult = await signPlcOperation(
			data.sourcePdsEndpoint,
			data.sourceAccessJwt,
			data.plcToken,
			targetPdsEndpoint,
			`did:key:${instance.signingKeyPublic}`,
		);
		if (signResult.isErr()) throw signResult.error;

		// Submit to PLC directory
		const submitResult = await submitPlcOperation(
			instance.did,
			signResult.value.operation,
		);
		if (submitResult.isErr()) throw submitResult.error;

		// Activate account on target PDS (skip in local dev)
		if (!isLocalDev()) {
			const activateResult = await activateAccount(
				targetPdsEndpoint,
				'placeholder-auth-token',
			);
			if (activateResult.isErr()) {
				console.error('Failed to activate account:', activateResult.error);
			}
		}

		return { success: true };
	});
