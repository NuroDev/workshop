import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';
import {
	createR2Bucket,
	deleteDispatchWorker,
	deleteR2Bucket,
	deployDispatchWorker,
} from '~/lib/cloudflare-api';
import {
	generateAuthToken,
	generateJwtSecret,
	generateSigningKeypair,
	hashPassword,
} from '~/lib/crypto';
import { isLocalDev } from '~/lib/dispatch';

// TODO(@nuro): Replace with actual platform hostname once decided
const PLATFORM_HOSTNAME = 'pds.example.com';

interface ProvisionPdsInput {
	/** Data location for Durable Object placement */
	dataLocation: (typeof import('~/db/schema').DATA_LOCATIONS)[number];
	/** AT Protocol handle */
	handle: string;
	/** Desired PDS hostname (subdomain portion, e.g. "alice") */
	hostname: string;
	/** PDS account password */
	password: string;
}

interface ProvisionPdsResult {
	did: string;
	pdsHostname: string;
	pdsId: string;
}

/**
 * Read the pre-bundled PDS worker script.
 */
async function getPdsWorkerScript(): Promise<string> {
	const scriptPath = path.resolve(
		path.dirname(new URL(import.meta.url).pathname),
		'../../pds-template/dist/pds-worker.js',
	);
	return readFile(scriptPath, 'utf-8');
}

/**
 * Provision a new PDS instance for a user.
 *
 * Steps:
 * 1. Validate hostname availability
 * 2. Generate cryptographic material
 * 3. Create D1 records
 * 4. Create per-tenant R2 bucket (production only)
 * 5. Deploy worker to dispatch namespace (production only)
 * 6. Activate instance
 *
 * In local dev, steps 4 and 5 are skipped — the Dynamic Worker Loader
 * handles loading the PDS worker on-demand from the bundled script.
 */
export async function provisionPds(
	userId: string,
	input: ProvisionPdsInput,
): Promise<ProvisionPdsResult> {
	const pdsHostname = `${input.hostname}.${PLATFORM_HOSTNAME}`;
	const did = `did:web:${pdsHostname}`;
	const scriptName = `pds-${input.hostname}`;
	const r2BucketName = `pds-blobs-${input.hostname}`;
	const pdsId = `pds_${nanoid()}`;
	const domainId = `dom_${nanoid()}`;
	const now = new Date();
	const local = isLocalDev();

	// Step 1: Check hostname is not taken
	const existing = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.pdsHostname, pdsHostname),
	});

	if (existing) {
		throw new Error(`Hostname "${pdsHostname}" is already taken.`);
	}

	// Step 2: Generate cryptographic material
	const keypair = await generateSigningKeypair();
	const authToken = generateAuthToken();
	const jwtSecret = generateJwtSecret();
	const passwordHash = await hashPassword(input.password);

	// Step 3: Create D1 records
	await db.client.batch([
		db.client.insert(pdsInstance).values({
			createdAt: now,
			dataLocation: input.dataLocation,
			did,
			dispatchScriptName: scriptName,
			handle: input.handle,
			id: pdsId,
			pdsHostname,
			r2BucketName,
			signingKeyPublic: keypair.publicKey,
			status: 'provisioning',
			updatedAt: now,
			userId,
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
		if (local) {
			// Local dev: skip Cloudflare API calls.
			// The Dynamic Worker Loader will load the PDS worker on-demand
			// when a request comes in for this hostname.
			console.log(
				`[local] Provisioned PDS "${scriptName}" — skipping R2 bucket and dispatch worker deployment.`,
			);
		} else {
			// Step 4: Create per-tenant R2 bucket
			const bucketResult = await createR2Bucket(
				r2BucketName,
				input.dataLocation,
			);
			if (bucketResult.isErr()) {
				throw bucketResult.error;
			}

			// Step 5: Deploy worker to dispatch namespace
			const script = await getPdsWorkerScript();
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
					DATA_LOCATION: input.dataLocation,
					DID: did,
					HANDLE: input.handle,
					INITIAL_ACTIVE: 'true',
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

			if (deployResult.isErr()) {
				throw deployResult.error;
			}
		}

		// Step 6: Activate
		await db.client
			.update(pdsInstance)
			.set({ status: 'active', updatedAt: new Date() })
			.where(eq(pdsInstance.id, pdsId));

		return { did, pdsHostname, pdsId };
	} catch (error) {
		// Mark as errored in D1
		const message =
			error instanceof Error
				? error.message
				: 'Unknown provisioning error';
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
}

/**
 * Delete a PDS instance and all associated resources.
 */
export async function deletePds(pdsId: string): Promise<void> {
	const instance = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.id, pdsId),
	});

	if (!instance) {
		throw new Error(`PDS instance "${pdsId}" not found.`);
	}

	if (!isLocalDev()) {
		// Delete dispatch worker (best-effort)
		await deleteDispatchWorker(instance.dispatchScriptName);

		// Delete R2 bucket (best-effort)
		await deleteR2Bucket(instance.r2BucketName);
	} else {
		console.log(
			`[local] Deleting PDS "${instance.dispatchScriptName}" — skipping Cloudflare API cleanup.`,
		);
	}

	// Delete D1 records (cascade deletes domains + blob_usage)
	await db.client.delete(pdsInstance).where(eq(pdsInstance.id, pdsId));
}
